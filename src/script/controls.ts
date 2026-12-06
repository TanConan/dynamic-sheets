import type { Declaration, Expression, Interpolation, Span, ValueOption } from "@/script/ast";
import { DEFAULT_DISPLAYS, isDisplayOf, VALUE_DISPLAYS, type Display, type DisplayKind } from "@/script/displays";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { combineNumberFields, evaluateNumber, NO_SEGMENTS, numberFieldErrors, type NumberFieldResults, type NumberRange } from "@/script/number-range";
import { literalDisplay, needsControl, optionNamed, validateOptions, type InlineControlKind, type OptionSubject } from "@/script/options";
import { evaluateStyle, type ValueStyle } from "@/script/style";
import { isMapValue, typeOf, type Value } from "@/script/values";

export type { InlineControlKind } from "@/script/options";

export const NUMBER_CONTROL_DEFAULTS: NumberRange = { min: 0, max: 20, step: 1 };

export const PROGRESS_WIDTH_DEFAULT = 6;

export interface FixedValue {
  value: Value;
  span: Span;
}

export interface Choice {
  key: string;
  label: Value;
}

export type InlineControl = { name: string } & (
  | { kind: "checkbox"; checked: boolean; valueSpan?: Span; display: Display<"checkbox"> }
  | {
      kind: "number";
      value: number;
      valueSpan?: Span;
      range: NumberRange;
      buttons: boolean;
      display: Display<"number">;
      segments: number;
      width: number;
    }
  | { kind: "choice"; value: string; valueSpan: Span; choices: Choice[]; display: Display<"choice"> }
);

export interface ValuePresentation {
  control?: InlineControl;
  style?: ValueStyle;
  errors: ScriptError[];
}

interface Presented {
  name: string;
  value: Value;
  options: readonly ValueOption[];
}

export function fixedValueOf(expression: Expression): FixedValue | undefined {
  if (expression.kind === "literal") {
    return { value: expression.value, span: expression.span };
  }
  if (expression.kind === "unary" && expression.operator === "-" && expression.operand.kind === "literal" && typeof expression.operand.value === "number") {
    return { value: -expression.operand.value, span: expression.span };
  }
  return undefined;
}

export function controlKindOf(value: Value): InlineControlKind | undefined {
  switch (typeof value) {
    case "boolean":
      return "checkbox";
    case "number":
      return "number";
    case "string":
      return "choice";
    default:
      return undefined;
  }
}

export function declarationSubject(declaration: Declaration): OptionSubject {
  const fixed = fixedValueOf(declaration.expression);
  return (fixed === undefined ? undefined : controlKindOf(fixed.value)) ?? "value";
}

export function validateDeclarationOptions(declaration: Declaration): ScriptError | undefined {
  const { options, expression } = declaration;
  if (options === undefined) {
    return undefined;
  }
  const subject = declarationSubject(declaration);
  const display = literalDisplay(optionNamed(options, "display"));
  if (subject === "value" && options.some((option) => needsControl(option.name, display))) {
    return scriptError("optionsNeedFixedValue", {}, expression.span);
  }
  return validateOptions(subject, options, fixedValueOf(expression)?.span ?? expression.span);
}

export function validateInterpolationOptions({ expression, options }: Interpolation): ScriptError | undefined {
  return options === undefined ? undefined : validateOptions("value", options, expression.span);
}

export function presentInterpolation(interpolation: Interpolation, source: string, result: Result<Value>, scope: Scope): ValuePresentation {
  if (!result.ok) {
    return { errors: [] };
  }
  return presentValue({ name: source.trim(), value: result.value, options: interpolation.options ?? [] }, scope);
}

export function presentDeclaration(declaration: Declaration, result: Result<Value>, scope: Scope): ValuePresentation {
  if (!result.ok) {
    return { errors: [] };
  }
  const options = declaration.options ?? [];
  const presented = { name: declaration.name, value: result.value, options };
  const fixed = fixedValueOf(declaration.expression);
  const subject = declarationSubject(declaration);
  if (fixed === undefined || subject === "value" || (subject !== "checkbox" && declaration.options === undefined)) {
    return presentValue(presented, scope);
  }
  const style = styleOf(options, scope);
  const control = controlOf(subject, presented, fixed, scope);
  return { ...control, ...style, errors: [...control.errors, ...style.errors] };
}

export function declarationChoiceKeys(declaration: Declaration, scope?: Scope): string[] | undefined {
  const fixed = fixedValueOf(declaration.expression);
  const expression = optionNamed(declaration.options ?? [], "options")?.value;
  if (typeof fixed?.value !== "string" || expression === undefined) {
    return undefined;
  }
  if (expression.kind === "map") {
    return expression.entries.map((entry) => entry.key);
  }
  const result = scope === undefined ? undefined : evaluateExpression(expression, scope);
  return result?.ok && isMapValue(result.value) ? [...result.value.keys()] : undefined;
}

function presentValue(presented: Presented, scope: Scope): ValuePresentation {
  const style = styleOf(presented.options, scope);
  const control = readOnlyControl(presented, scope);
  return { ...control, ...style, errors: [...control.errors, ...style.errors] };
}

function styleOf(options: readonly ValueOption[], scope: Scope): { style?: ValueStyle; errors: ScriptError[] } {
  const expression = optionNamed(options, "style")?.value;
  if (expression === undefined) {
    return { errors: [] };
  }
  const result = evaluateStyle(expression, scope, "value");
  return result.ok ? { style: result.value, errors: [] } : { errors: [result.error] };
}

function controlOf(kind: InlineControlKind, presented: Presented, fixed: { value: Value; span: Span }, scope: Scope): ValuePresentation {
  const { name, options } = presented;
  if (kind === "checkbox" && typeof presented.value === "boolean") {
    return checkboxControl(name, presented.value, fixed.span, displayOption(options, "checkbox"));
  }
  if (kind === "number" && typeof fixed.value === "number") {
    return numberControl(name, fixed.value, fixed.span, options, scope);
  }
  if (kind === "choice" && typeof fixed.value === "string") {
    return choiceControl(name, fixed.value, fixed.span, options, scope);
  }
  return { errors: [] };
}

function readOnlyControl({ name, value, options }: Presented, scope: Scope): ValuePresentation {
  const displayEntry = optionNamed(options, "display");
  const display = literalDisplay(displayEntry);
  if (typeof value === "boolean") {
    if (display !== undefined && !isDisplayOf("checkbox", display)) {
      return { errors: [displayNotForType(display, value, displayEntry)] };
    }
    return checkboxControl(name, value, undefined, isDisplayOf("checkbox", display) ? display : DEFAULT_DISPLAYS.checkbox);
  }
  if (display === undefined) {
    return { errors: [] };
  }
  if (typeof value === "number" && (VALUE_DISPLAYS.number as readonly string[]).includes(display)) {
    return numberControl(name, value, undefined, options, scope);
  }
  return { errors: [displayNotForType(display, value, displayEntry)] };
}

function displayNotForType(display: string, value: Value, option: ValueOption | undefined) {
  return scriptError("displayNotForType", { display, type: typeOf(value) }, option?.span);
}

function displayOption<Kind extends DisplayKind>(options: readonly ValueOption[], kind: Kind): Display<Kind> {
  const display = literalDisplay(optionNamed(options, "display"));
  return isDisplayOf(kind, display) ? display : DEFAULT_DISPLAYS[kind];
}

function checkboxControl(name: string, checked: boolean, valueSpan: Span | undefined, display: Display<"checkbox">): ValuePresentation {
  return { control: { name, kind: "checkbox", checked, ...(valueSpan === undefined ? {} : { valueSpan }), display }, errors: [] };
}

function numberControl(name: string, value: number, valueSpan: Span | undefined, options: readonly ValueOption[], scope: Scope): ValuePresentation {
  const display = displayOption(options, "number");
  const numberOption = (optionName: string, fallback: number): Result<number> => {
    const expression = optionNamed(options, optionName)?.value;
    return expression === undefined ? success(fallback) : evaluateNumber(success(expression), scope);
  };
  const fields: NumberFieldResults = {
    min: numberOption("min", NUMBER_CONTROL_DEFAULTS.min),
    max: numberOption("max", NUMBER_CONTROL_DEFAULTS.max),
    step: numberOption("step", NUMBER_CONTROL_DEFAULTS.step),
    segments: numberOption("segments", NO_SEGMENTS),
  };
  const fieldErrors = numberFieldErrors(fields);
  const width = positiveWidth(numberOption("width", PROGRESS_WIDTH_DEFAULT), optionNamed(options, "width")?.value?.span);
  const buttons = switchOption(optionNamed(options, "buttons"), false, scope);
  const errors = [
    ...fieldErrors.min,
    ...fieldErrors.max,
    ...fieldErrors.step,
    ...fieldErrors.segments,
    ...(width.ok ? [] : [width.error]),
    ...(buttons.ok ? [] : [buttons.error]),
  ];
  const settings = combineNumberFields(fields);
  if (errors.length > 0 || !settings.ok || !width.ok || !buttons.ok) {
    return { errors };
  }
  const { range, segments } = settings.value;
  return {
    control: {
      name,
      kind: "number",
      value,
      ...(valueSpan === undefined ? {} : { valueSpan }),
      range,
      buttons: buttons.value,
      display,
      segments,
      width: width.value,
    },
    errors: [],
  };
}

function positiveWidth(width: Result<number>, span: Span | undefined): Result<number> {
  return !width.ok || width.value > 0 ? width : failure(scriptError("widthNotPositive", {}, span));
}

function switchOption(option: ValueOption | undefined, fallback: boolean, scope: Scope): Result<boolean> {
  if (option === undefined) {
    return success(fallback);
  }
  if (option.value === undefined) {
    return success(true);
  }
  const result = evaluateExpression(option.value, scope);
  if (!result.ok) {
    return result;
  }
  return typeof result.value === "boolean"
    ? success(result.value)
    : failure(scriptError("expectedType", { expected: "boolean", actual: typeOf(result.value) }, option.value.span));
}

function choiceControl(name: string, value: string, valueSpan: Span, options: readonly ValueOption[], scope: Scope): ValuePresentation {
  const expression = optionNamed(options, "options")?.value;
  if (expression === undefined) {
    return { errors: [scriptError("optionsRequired", {}, valueSpan)] };
  }
  const result = evaluateExpression(expression, scope);
  if (!result.ok) {
    return { errors: [result.error] };
  }
  if (!isMapValue(result.value)) {
    return { errors: [scriptError("expectedType", { expected: "map", actual: typeOf(result.value) }, expression.span)] };
  }
  if (result.value.size === 0) {
    return { errors: [scriptError("noOptions", {}, expression.span)] };
  }
  const choices = [...result.value].map(([key, label]): Choice => ({ key, label }));
  if (!choices.some((choice) => choice.key === value)) {
    return { errors: [scriptError("notAnOption", { value }, valueSpan)] };
  }
  return { control: { name, kind: "choice", value, valueSpan, choices, display: displayOption(options, "choice") }, errors: [] };
}
