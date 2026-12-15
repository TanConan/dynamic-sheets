import { fixedValueOf, type Declaration, type Interpolation, type Span } from "@/script/ast";
import { DEFAULT_DISPLAYS, isDisplayOf, TAG_DISPLAY, VALUE_DISPLAYS, type Display, type DisplayKind } from "@/script/displays";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import type { Scope } from "@/script/evaluator";
import { combineNumberFields, NO_SEGMENTS, numberFieldErrors, type NumberFieldResults, type NumberRange } from "@/script/number-range";
import {
  checkedOptions,
  displayIn,
  evaluateOption,
  optionExpression,
  optionSpan,
  optionValueSpan,
  resolveOptions,
  styleIn,
  writtenOptionSet,
  type OptionSet,
} from "@/script/option-set";
import {
  DEFAULT_IMAGE_FIT,
  DEFAULT_IMAGE_VERTICAL_ALIGN,
  IMAGE_KEYWORD_OPTIONS,
  isImageKeyword,
  type ImageKeywordOption,
  type ImageSize,
} from "@/script/image-size";
import { typeBoundOption, writtenOptionsError, type InlineControlKind, type OptionCheckSpans, type OptionSubject } from "@/script/options";
import { isValidDecimals, MAX_DECIMALS, NUMBER_FORMAT_OPTIONS, type NumberFormat } from "@/script/number-format";
import type { ValueStyle } from "@/script/style";
import { isImageReference, isMapValue, sourceLiteral, stringParts, typeOf, type StringPart, type Value } from "@/script/values";

export type { InlineControlKind } from "@/script/options";

export const NUMBER_CONTROL_DEFAULTS: NumberRange = { min: 0, max: 20, step: 1 };

export const PROGRESS_WIDTH_DEFAULT = 6;

export interface Choice {
  key: string;
  label: Value;
}

export type InlineControl = { name?: string; disabled?: true } & (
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
      format?: NumberFormat;
    }
  | { kind: "choice"; value: string; valueSpan: Span; choices: Choice[]; display: Display<"choice"> }
);

export interface ValuePresentation {
  control?: InlineControl;
  style?: ValueStyle;
  tag?: true;
  tooltip?: Value;
  imageSize?: ImageSize;
  numberFormat?: NumberFormat;
  errors: ScriptError[];
}

interface Presented {
  name?: string;
  value: Value;
  options: OptionSet;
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
  const { options } = declaration;
  return options === undefined ? undefined : writtenOptionsError(declarationSubject(declaration), options, declarationCheckSpans(declaration));
}

export function validateInterpolationOptions({ expression, options }: Interpolation): ScriptError | undefined {
  return options === undefined ? undefined : writtenOptionsError("value", options, { required: expression.span });
}

export function presentInterpolation(interpolation: Interpolation, source: string, result: Result<Value>, scope: Scope): ValuePresentation {
  if (!result.ok) {
    return { errors: [] };
  }
  const options = checkedOptions(interpolation.options, "value", { required: interpolation.expression.span }, scope);
  return options.ok ? presentValue({ name: source.trim(), value: result.value, options: options.value }, scope) : { errors: [options.error] };
}

export function presentDeclaration(declaration: Declaration, result: Result<Value>, scope: Scope): ValuePresentation {
  if (!result.ok || declaration.options === undefined) {
    return { errors: [] };
  }
  const subject = declarationSubject(declaration);
  const options = checkedOptions(declaration.options, subject, declarationCheckSpans(declaration), scope);
  if (!options.ok) {
    return { errors: [options.error] };
  }
  const presented = { ...nameOf(declaration.name), value: result.value, options: options.value };
  const fixed = fixedValueOf(declaration.expression);
  if (fixed === undefined || subject === "value") {
    return presentValue(presented, scope);
  }
  const style = styleOf(options.value, scope);
  const control = controlOf(subject, presented, fixed, scope);
  const enabled = typedOption(options.value, "enabled", "boolean", true, scope);
  const disabled = enabled.ok && !enabled.value && control.control !== undefined ? { control: { ...control.control, disabled: true as const } } : {};
  return { ...control, ...disabled, ...style, errors: [...control.errors, ...(enabled.ok ? [] : [enabled.error]), ...style.errors] };
}

export function declarationChoiceKeys(declaration: Declaration, scope?: Scope): string[] | undefined {
  const fixed = fixedValueOf(declaration.expression);
  if (typeof fixed?.value !== "string") {
    return undefined;
  }
  const resolved = scope === undefined ? undefined : resolveOptions(declaration.options, scope);
  const option = (resolved?.ok ? resolved.value : writtenOptionSet(declaration.options)).options.get("options");
  const expression = option === undefined ? undefined : optionExpression(option);
  if (expression?.kind === "map") {
    return expression.entries.map((entry) => entry.key);
  }
  const result = option === undefined || scope === undefined ? undefined : evaluateOption(option, scope);
  return result?.ok && isMapValue(result.value) ? [...result.value.keys()] : undefined;
}

function declarationCheckSpans({ expression }: Declaration): OptionCheckSpans {
  return { required: fixedValueOf(expression)?.span ?? expression.span, fixedValue: expression.span };
}

function presentValue(presented: Presented, scope: Scope): ValuePresentation {
  const style = styleOf(presented.options, scope);
  const control = isImageReference(presented.value) ? imagePresentation(presented, scope) : readOnlyControl(presented, scope);
  return { ...control, ...style, errors: [...control.errors, ...style.errors] };
}

function styleOf(options: OptionSet, scope: Scope): { style?: ValueStyle; errors: ScriptError[] } {
  const result = styleIn(options, scope);
  if (result === undefined) {
    return { errors: [] };
  }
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

function imagePresentation({ value, options }: Presented, scope: Scope): ValuePresentation {
  const display = displayIn(options);
  if (display !== undefined) {
    return { errors: [displayNotForType(display, value, optionSpanOf(options, "display"))] };
  }
  const width = imageLength(options, "width", scope);
  const height = imageLength(options, "height", scope);
  const fit = imageKeyword(options, "fit", scope);
  const verticalAlign = imageKeyword(options, "verticalAlign", scope);
  const errors = [width, height, fit, verticalAlign].flatMap((result) => (result.ok ? [] : [result.error]));
  if (!width.ok || !height.ok || !fit.ok || !verticalAlign.ok) {
    return { errors };
  }
  if (width.value === undefined && height.value === undefined && fit.value === undefined && verticalAlign.value === undefined) {
    return { errors: [] };
  }
  const imageSize: ImageSize = {
    ...(width.value === undefined ? {} : { width: width.value }),
    ...(height.value === undefined ? {} : { height: height.value }),
    fit: fit.value ?? DEFAULT_IMAGE_FIT,
    verticalAlign: verticalAlign.value ?? DEFAULT_IMAGE_VERTICAL_ALIGN,
  };
  return { imageSize, errors: [] };
}

function imageLength(options: OptionSet, name: string, scope: Scope): Result<number | undefined> {
  const option = options.options.get(name);
  if (option === undefined) {
    return success(undefined);
  }
  const length = typedOption(options, name, "number", 0, scope);
  if (!length.ok) {
    return length;
  }
  return length.value > 0 ? length : failure(scriptError("sizeNotPositive", { name }, optionValueSpan(option)));
}

function imageKeyword<Name extends ImageKeywordOption>(
  options: OptionSet,
  name: Name,
  scope: Scope,
): Result<(typeof IMAGE_KEYWORD_OPTIONS)[Name][number] | undefined> {
  const option = options.options.get(name);
  const result = option === undefined ? undefined : evaluateOption(option, scope);
  if (option === undefined || result === undefined) {
    return success(undefined);
  }
  if (!result.ok) {
    return result;
  }
  return isImageKeyword(name, result.value) ? success(result.value) : failure(invalidImageKeyword(name, optionValueSpan(option)));
}

function invalidImageKeyword(name: ImageKeywordOption, span: Span) {
  const allowed = IMAGE_KEYWORD_OPTIONS[name].map((keyword) => sourceLiteral(keyword)).join(", ");
  return name === "fit" ? scriptError("invalidFit", { fits: allowed }, span) : scriptError("invalidVerticalAlign", { alignments: allowed }, span);
}

function readOnlyControl({ name, value, options }: Presented, scope: Scope): ValuePresentation {
  const display = displayIn(options);
  const displaySpan = optionSpanOf(options, "display");
  const typeBound = typeBoundOption(options.options.keys(), display, typeOf(value));
  if (typeBound !== undefined) {
    return { errors: [scriptError("optionNotForType", { name: typeBound, type: typeOf(value) }, optionSpanOf(options, typeBound))] };
  }
  if (typeof value === "boolean") {
    if (display !== undefined && !isDisplayOf("checkbox", display)) {
      return { errors: [displayNotForType(display, value, displaySpan)] };
    }
    return checkboxControl(name, value, undefined, isDisplayOf("checkbox", display) ? display : DEFAULT_DISPLAYS.checkbox);
  }
  if (display === undefined) {
    return typeof value === "number" ? numberFormatPresentation(options, scope) : { errors: [] };
  }
  if (display === TAG_DISPLAY && !isMapValue(value)) {
    const tag = tagPresentation(options, scope);
    const format = typeof value === "number" ? numberFormatPresentation(options, scope) : formatOptionNotForType(options, value);
    return { ...tag, ...format, errors: [...tag.errors, ...format.errors] };
  }
  if (typeof value === "number" && (VALUE_DISPLAYS.number as readonly string[]).includes(display)) {
    return numberControl(name, value, undefined, options, scope);
  }
  return { errors: [displayNotForType(display, value, displaySpan)] };
}

function numberFormatPresentation(options: OptionSet, scope: Scope): ValuePresentation {
  const { format, errors } = numberFormatOf(options, scope);
  return format === undefined ? { errors } : { numberFormat: format, errors };
}

function formatOptionNotForType(options: OptionSet, value: Value): ValuePresentation {
  const name = NUMBER_FORMAT_OPTIONS.find((candidate) => options.options.has(candidate));
  return name === undefined ? { errors: [] } : { errors: [scriptError("optionNotForType", { name, type: typeOf(value) }, optionSpanOf(options, name))] };
}

function numberFormatOf(options: OptionSet, scope: Scope): { format?: NumberFormat; errors: ScriptError[] } {
  if (!NUMBER_FORMAT_OPTIONS.some((name) => options.options.has(name))) {
    return { errors: [] };
  }
  const decimals = decimalsOption(options, scope);
  const sign = typedOption(options, "sign", "boolean", false, scope);
  const grouping = typedOption(options, "grouping", "boolean", false, scope);
  const unit = unitOption(options, scope);
  if (!decimals.ok || !sign.ok || !grouping.ok || !unit.ok) {
    return { errors: [decimals, sign, grouping, unit].flatMap((result) => (result.ok ? [] : [result.error])) };
  }
  const format: NumberFormat = {
    ...(decimals.value === undefined ? {} : { decimals: decimals.value }),
    ...(sign.value ? { sign: true as const } : {}),
    ...(grouping.value ? { grouping: true as const } : {}),
    ...(unit.value === undefined ? {} : { unit: unit.value }),
  };
  return { format, errors: [] };
}

function decimalsOption(options: OptionSet, scope: Scope): Result<number | undefined> {
  const option = options.options.get("decimals");
  if (option === undefined) {
    return success(undefined);
  }
  const decimals = typedOption(options, "decimals", "number", 0, scope);
  if (!decimals.ok) {
    return decimals;
  }
  return isValidDecimals(decimals.value) ? decimals : failure(scriptError("invalidDecimals", { max: MAX_DECIMALS }, optionValueSpan(option)));
}

function unitOption(options: OptionSet, scope: Scope): Result<readonly StringPart[] | undefined> {
  const option = options.options.get("unit");
  const result = option === undefined ? undefined : evaluateOption(option, scope);
  if (option === undefined || result === undefined) {
    return success(undefined);
  }
  if (!result.ok) {
    return result;
  }
  if (isMapValue(result.value)) {
    return failure(scriptError("expectedType", { expected: "string", actual: "map" }, optionValueSpan(option)));
  }
  if (isImageReference(result.value)) {
    return failure(scriptError("imageNotJoinable", {}, optionValueSpan(option)));
  }
  return success(stringParts(result.value));
}

function tagPresentation(options: OptionSet, scope: Scope): ValuePresentation {
  const option = options.options.get("tooltip");
  const tooltip = option === undefined ? undefined : evaluateOption(option, scope);
  if (tooltip === undefined) {
    return { tag: true, errors: [] };
  }
  return tooltip.ok ? { tag: true, tooltip: tooltip.value, errors: [] } : { tag: true, errors: [tooltip.error] };
}

function optionSpanOf(options: OptionSet, name: string) {
  const option = options.options.get(name);
  return option === undefined ? undefined : optionSpan(option);
}

function displayNotForType(display: string, value: Value, span: Span | undefined) {
  return scriptError("displayNotForType", { display, type: typeOf(value) }, span);
}

function displayOption<Kind extends DisplayKind>(options: OptionSet, kind: Kind): Display<Kind> {
  const display = displayIn(options);
  return isDisplayOf(kind, display) ? display : DEFAULT_DISPLAYS[kind];
}

function checkboxControl(name: string | undefined, checked: boolean, valueSpan: Span | undefined, display: Display<"checkbox">): ValuePresentation {
  return { control: { ...nameOf(name), kind: "checkbox", checked, ...(valueSpan === undefined ? {} : { valueSpan }), display }, errors: [] };
}

function numberControl(name: string | undefined, value: number, valueSpan: Span | undefined, options: OptionSet, scope: Scope): ValuePresentation {
  const display = displayOption(options, "number");
  const numberOption = (optionName: string, fallback: number) => typedOption(options, optionName, "number", fallback, scope);
  const fields: NumberFieldResults = {
    min: numberOption("min", NUMBER_CONTROL_DEFAULTS.min),
    max: numberOption("max", NUMBER_CONTROL_DEFAULTS.max),
    step: numberOption("step", NUMBER_CONTROL_DEFAULTS.step),
    segments: numberOption("segments", NO_SEGMENTS),
  };
  const fieldErrors = numberFieldErrors(fields);
  const widthOption = options.options.get("width");
  const width = positiveWidth(numberOption("width", PROGRESS_WIDTH_DEFAULT), widthOption === undefined ? undefined : optionValueSpan(widthOption));
  const buttons = typedOption(options, "buttons", "boolean", false, scope);
  const { format, errors: formatErrors } = numberFormatOf(options, scope);
  const errors = [
    ...formatErrors,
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
      ...nameOf(name),
      kind: "number",
      value,
      ...(valueSpan === undefined ? {} : { valueSpan }),
      range,
      buttons: buttons.value,
      display,
      segments,
      width: width.value,
      ...(format === undefined ? {} : { format }),
    },
    errors: [],
  };
}

function positiveWidth(width: Result<number>, span: Span | undefined): Result<number> {
  return !width.ok || width.value > 0 ? width : failure(scriptError("sizeNotPositive", { name: "width" }, span));
}

function typedOption<Type extends "number" | "boolean">(
  options: OptionSet,
  name: string,
  type: Type,
  fallback: Type extends "number" ? number : boolean,
  scope: Scope,
): Result<Type extends "number" ? number : boolean> {
  const option = options.options.get(name);
  if (option === undefined) {
    return success(fallback);
  }
  const result = evaluateOption(option, scope) ?? success(true);
  if (!result.ok) {
    return result;
  }
  return typeof result.value === type
    ? success(result.value as Type extends "number" ? number : boolean)
    : failure(scriptError("expectedType", { expected: type, actual: typeOf(result.value) }, optionValueSpan(option)));
}

function choiceControl(name: string | undefined, value: string, valueSpan: Span, options: OptionSet, scope: Scope): ValuePresentation {
  const option = options.options.get("options");
  const result = option === undefined ? undefined : evaluateOption(option, scope);
  if (option === undefined || result === undefined) {
    return { errors: [scriptError("optionsRequired", {}, valueSpan)] };
  }
  if (!result.ok) {
    return { errors: [result.error] };
  }
  const span = optionValueSpan(option);
  if (!isMapValue(result.value)) {
    return { errors: [scriptError("expectedType", { expected: "map", actual: typeOf(result.value) }, span)] };
  }
  if (result.value.size === 0) {
    return { errors: [scriptError("noOptions", {}, span)] };
  }
  const choices = [...result.value].map(([key, label]): Choice => ({ key, label }));
  if (!choices.some((choice) => choice.key === value)) {
    return { errors: [scriptError("notAnOption", { value }, valueSpan)] };
  }
  return { control: { ...nameOf(name), kind: "choice", value, valueSpan, choices, display: displayOption(options, "choice") }, errors: [] };
}

function nameOf(name: string | undefined) {
  return name === undefined ? {} : { name };
}
