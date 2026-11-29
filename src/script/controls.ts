import type { Declaration, DeclarationOption, Expression, Span } from "@/script/ast";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { combineRange, evaluateNumber, rangeFieldErrors, type NumberRange, type RangeField, type RangeFieldResults } from "@/script/number-range";
import { formatValue, typeOf, type Value } from "@/script/values";

export const NUMBER_CONTROL_OPTIONS = ["min", "max", "step", "buttons"] as const;

export type NumberControlOption = (typeof NUMBER_CONTROL_OPTIONS)[number];

export const NUMBER_CONTROL_DEFAULTS: NumberRange = { min: 0, max: 20, step: 1 };

export interface FixedValue {
  value: Value;
  span: Span;
}

export interface SelectChoice {
  key: string;
  label: string;
}

export type InlineControl = { name: string } & (
  | { kind: "checkbox"; checked: boolean; valueSpan?: Span }
  | { kind: "number"; value: number; valueSpan: Span; range: NumberRange; buttons: boolean }
  | { kind: "select"; value: string; valueSpan: Span; choices: SelectChoice[] }
);

export interface RenderedControl {
  control?: InlineControl;
  errors: ScriptError[];
}

const ESCAPED_CHARACTERS: Record<string, string> = { "\\": "\\\\", '"': '\\"', "\n": "\\n", "\t": "\\t" };

export function fixedValueOf(expression: Expression): FixedValue | undefined {
  if (expression.kind === "literal") {
    return { value: expression.value, span: expression.span };
  }
  if (expression.kind === "unary" && expression.operator === "-" && expression.operand.kind === "literal" && typeof expression.operand.value === "number") {
    return { value: -expression.operand.value, span: expression.span };
  }
  return undefined;
}

export function validateDeclarationOptions(declaration: Declaration): ScriptError | undefined {
  const { options } = declaration;
  if (options === undefined) {
    return undefined;
  }
  const fixed = fixedValueOf(declaration.expression);
  if (fixed === undefined) {
    return scriptError("optionsNeedFixedValue", {}, declaration.expression.span);
  }
  const [first] = options;
  if (typeof fixed.value === "boolean" && first !== undefined) {
    return scriptError("checkboxWithoutOptions", {}, first.span);
  }

  const seen = new Set<string>();
  for (const option of options) {
    if (seen.has(option.name)) {
      return scriptError("duplicateOption", { name: option.name }, option.nameSpan);
    }
    seen.add(option.name);
    if (typeof fixed.value === "number") {
      const error = numberOptionError(option);
      if (error !== undefined) {
        return error;
      }
    }
  }
  return undefined;
}

export function expressionControl(source: string, value: Value): InlineControl | undefined {
  return typeof value === "boolean" ? { name: source.trim(), kind: "checkbox", checked: value } : undefined;
}

export function renderDeclarationControl(declaration: Declaration, result: Result<Value>, scope: Scope): RenderedControl {
  if (!result.ok) {
    return { errors: [] };
  }
  const fixed = fixedValueOf(declaration.expression);
  if (typeof result.value === "boolean") {
    return {
      control: { name: declaration.name, kind: "checkbox", checked: result.value, ...(fixed === undefined ? {} : { valueSpan: fixed.span }) },
      errors: [],
    };
  }
  const { options } = declaration;
  if (options === undefined || fixed === undefined) {
    return { errors: [] };
  }
  if (typeof fixed.value === "number") {
    return numberControl(declaration.name, fixed.value, fixed.span, options, scope);
  }
  if (typeof fixed.value === "string") {
    return selectControl(declaration.name, fixed.value, fixed.span, options, scope);
  }
  return { errors: [] };
}

export function declarationChoiceKeys(declaration: Declaration): string[] | undefined {
  const fixed = fixedValueOf(declaration.expression);
  return declaration.options === undefined || typeof fixed?.value !== "string" ? undefined : declaration.options.map((option) => option.name);
}

export function sourceLiteral(value: Value): string {
  if (typeof value !== "string") {
    return String(value);
  }
  return `"${value.replace(/[\\"\n\t]/g, (char) => ESCAPED_CHARACTERS[char] ?? char)}"`;
}

function isNumberControlOption(name: string): name is NumberControlOption {
  return (NUMBER_CONTROL_OPTIONS as readonly string[]).includes(name);
}

function numberOptionError(option: DeclarationOption): ScriptError | undefined {
  if (!isNumberControlOption(option.name)) {
    return scriptError("unknownOption", { name: option.name }, option.nameSpan);
  }
  if (option.name !== "buttons" && option.value === undefined) {
    return scriptError("optionNeedsValue", { name: option.name }, option.span);
  }
  return undefined;
}

function numberControl(name: string, value: number, valueSpan: Span, options: readonly DeclarationOption[], scope: Scope): RenderedControl {
  const optionNamed = (name: NumberControlOption) => options.find((option) => option.name === name);
  const field = (name: RangeField): Result<number> => {
    const expression = optionNamed(name)?.value;
    return expression === undefined ? success(NUMBER_CONTROL_DEFAULTS[name]) : evaluateNumber(success(expression), scope);
  };
  const fields: RangeFieldResults = { min: field("min"), max: field("max"), step: field("step") };
  const fieldErrors = rangeFieldErrors(fields);
  const buttons = buttonsOption(optionNamed("buttons"), scope);
  const errors = [...fieldErrors.min, ...fieldErrors.max, ...fieldErrors.step, ...(buttons.ok ? [] : [buttons.error])];
  const range = combineRange(fields);
  if (errors.length > 0 || !range.ok || !buttons.ok) {
    return { errors };
  }
  return { control: { name, kind: "number", value, valueSpan, range: range.value, buttons: buttons.value }, errors: [] };
}

function buttonsOption(option: DeclarationOption | undefined, scope: Scope): Result<boolean> {
  if (option === undefined) {
    return success(false);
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
    : failure(scriptError("expectedBoolean", { actual: typeOf(result.value) }, option.value.span));
}

function selectControl(name: string, value: string, valueSpan: Span, options: readonly DeclarationOption[], scope: Scope): RenderedControl {
  const errors: ScriptError[] = [];
  const choices = options.map((option): SelectChoice => {
    const label = option.value === undefined ? success(option.name) : evaluateExpression(option.value, scope);
    if (!label.ok) {
      errors.push(label.error);
      return { key: option.name, label: "?" };
    }
    return { key: option.name, label: formatValue(label.value) };
  });
  if (!choices.some((choice) => choice.key === value)) {
    errors.push(scriptError("notAnOption", { value }, valueSpan));
  }
  return errors.length > 0 ? { errors } : { control: { name, kind: "select", value, valueSpan, choices }, errors: [] };
}
