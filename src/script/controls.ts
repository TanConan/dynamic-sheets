import type { Declaration, DeclarationOption, Expression, Span } from "@/script/ast";
import { DEFAULT_DISPLAYS, DISPLAYS, isDisplayOf, type Display, type DisplayKind } from "@/script/displays";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { combineNumberFields, evaluateNumber, NO_SEGMENTS, numberFieldErrors, type NumberFieldResults, type NumberRange } from "@/script/number-range";
import { formatValue, isMapValue, sourceLiteral, typeOf, type Value } from "@/script/values";

export type InlineControlKind = "checkbox" | "number" | "choice";

interface ControlSpec {
  options: readonly string[];
  switches: readonly string[];
  required: readonly string[];
  display?: DisplayKind;
  displayOptions?: Readonly<Record<string, readonly string[]>>;
}

export const CONTROL_SPECS: Record<InlineControlKind, ControlSpec> = {
  checkbox: { options: ["display", "checkmark"], switches: ["checkmark"], required: [], display: "checkbox" },
  number: {
    options: ["display", "min", "max", "step", "buttons"],
    switches: ["buttons"],
    required: [],
    display: "number",
    displayOptions: { progress: ["width", "segments"] },
  },
  choice: { options: ["display", "options"], switches: [], required: ["options"], display: "choice" },
};

export const NUMBER_CONTROL_DEFAULTS: NumberRange = { min: 0, max: 20, step: 1 };

export const PROGRESS_WIDTH_DEFAULT = 6;

const CHECKMARK_DEFAULT = true;

export interface FixedValue {
  value: Value;
  span: Span;
}

export interface Choice {
  key: string;
  label: string;
}

export type InlineControl = { name: string } & (
  | { kind: "checkbox"; checked: boolean; valueSpan?: Span; display: Display<"checkbox">; checkmark: boolean }
  | {
      kind: "number";
      value: number;
      valueSpan: Span;
      range: NumberRange;
      buttons: boolean;
      display: Display<"number">;
      segments: number;
      width: number;
    }
  | { kind: "choice"; value: string; valueSpan: Span; choices: Choice[]; display: Display<"choice"> }
);

export interface RenderedControl {
  control?: InlineControl;
  errors: ScriptError[];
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

export function validateDeclarationOptions(declaration: Declaration): ScriptError | undefined {
  const { options } = declaration;
  if (options === undefined) {
    return undefined;
  }
  const fixed = fixedValueOf(declaration.expression);
  const kind = fixed === undefined ? undefined : controlKindOf(fixed.value);
  if (fixed === undefined || kind === undefined) {
    return scriptError("optionsNeedFixedValue", {}, declaration.expression.span);
  }
  const spec = CONTROL_SPECS[kind];
  const allowed = controlOptions(kind, literalDisplay(optionNamed(options, "display")));
  const seen = new Set<string>();
  for (const option of options) {
    if (seen.has(option.name)) {
      return scriptError("duplicateOption", { name: option.name }, option.nameSpan);
    }
    seen.add(option.name);
    const error = controlOptionError(option, spec, allowed);
    if (error !== undefined) {
      return error;
    }
  }
  const missing = spec.required.find((name) => !seen.has(name));
  return missing === undefined ? undefined : scriptError("optionsRequired", {}, fixed.span);
}

export function controlOptions(kind: InlineControlKind, display: string | undefined): readonly string[] {
  const { options, displayOptions } = CONTROL_SPECS[kind];
  const extra = display === undefined ? undefined : displayOptions?.[display];
  return extra === undefined ? options : [...options, ...extra];
}

export function expressionControl(source: string, value: Value): InlineControl | undefined {
  return typeof value === "boolean"
    ? { name: source.trim(), kind: "checkbox", checked: value, display: DEFAULT_DISPLAYS.checkbox, checkmark: CHECKMARK_DEFAULT }
    : undefined;
}

export function renderDeclarationControl(declaration: Declaration, result: Result<Value>, scope: Scope): RenderedControl {
  if (!result.ok) {
    return { errors: [] };
  }
  const fixed = fixedValueOf(declaration.expression);
  const options = declaration.options ?? [];
  if (typeof result.value === "boolean") {
    return checkboxControl(declaration.name, result.value, fixed?.span, options, scope);
  }
  if (declaration.options === undefined || fixed === undefined) {
    return { errors: [] };
  }
  if (typeof fixed.value === "number") {
    return numberControl(declaration.name, fixed.value, fixed.span, options, scope);
  }
  if (typeof fixed.value === "string") {
    return choiceControl(declaration.name, fixed.value, fixed.span, options, scope);
  }
  return { errors: [] };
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

function controlOptionError(option: DeclarationOption, spec: ControlSpec, allowed: readonly string[]): ScriptError | undefined {
  if (!allowed.includes(option.name)) {
    return scriptError("unknownOption", { name: option.name, options: allowed.join(", ") }, option.nameSpan);
  }
  if (!spec.switches.includes(option.name) && option.value === undefined) {
    return scriptError("optionNeedsValue", { name: option.name }, option.span);
  }
  if (option.name === "display" && spec.display !== undefined && displayValue(option, spec.display) === undefined) {
    return scriptError("invalidDisplay", { displays: DISPLAYS[spec.display].map((display) => sourceLiteral(display)).join(", ") }, option.span);
  }
  if (option.name === "options" && option.value?.kind === "map" && option.value.entries.length === 0) {
    return scriptError("noOptions", {}, option.value.span);
  }
  return undefined;
}

function optionNamed(options: readonly DeclarationOption[], name: string) {
  return options.find((option) => option.name === name);
}

function literalDisplay(option: DeclarationOption | undefined): string | undefined {
  const value = option?.value?.kind === "literal" ? option.value.value : undefined;
  return typeof value === "string" ? value : undefined;
}

function displayValue<Kind extends DisplayKind>(option: DeclarationOption | undefined, kind: Kind): Display<Kind> | undefined {
  const value = literalDisplay(option);
  return isDisplayOf(kind, value) ? value : undefined;
}

function displayOption<Kind extends DisplayKind>(options: readonly DeclarationOption[], kind: Kind): Display<Kind> {
  return displayValue(optionNamed(options, "display"), kind) ?? DEFAULT_DISPLAYS[kind];
}

function checkboxControl(name: string, checked: boolean, valueSpan: Span | undefined, options: readonly DeclarationOption[], scope: Scope): RenderedControl {
  const checkmark = switchOption(optionNamed(options, "checkmark"), CHECKMARK_DEFAULT, scope);
  if (!checkmark.ok) {
    return { errors: [checkmark.error] };
  }
  return {
    control: {
      name,
      kind: "checkbox",
      checked,
      ...(valueSpan === undefined ? {} : { valueSpan }),
      display: displayOption(options, "checkbox"),
      checkmark: checkmark.value,
    },
    errors: [],
  };
}

function numberControl(name: string, value: number, valueSpan: Span, options: readonly DeclarationOption[], scope: Scope): RenderedControl {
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
  return { control: { name, kind: "number", value, valueSpan, range, buttons: buttons.value, display, segments, width: width.value }, errors: [] };
}

function positiveWidth(width: Result<number>, span: Span | undefined): Result<number> {
  return !width.ok || width.value > 0 ? width : failure(scriptError("widthNotPositive", {}, span));
}

function switchOption(option: DeclarationOption | undefined, fallback: boolean, scope: Scope): Result<boolean> {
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

function choiceControl(name: string, value: string, valueSpan: Span, options: readonly DeclarationOption[], scope: Scope): RenderedControl {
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
  const choices = [...result.value].map(([key, label]): Choice => ({ key, label: formatValue(label) }));
  if (!choices.some((choice) => choice.key === value)) {
    return { errors: [scriptError("notAnOption", { value }, valueSpan)] };
  }
  return { control: { name, kind: "choice", value, valueSpan, choices, display: displayOption(options, "choice") }, errors: [] };
}
