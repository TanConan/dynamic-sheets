import type { Expression } from "@/script/ast";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { formatValue, typeOf } from "@/script/values";

export type RangeField = "min" | "max" | "step";

export type NumberField = RangeField | "segments";

export interface NumberRange {
  min: number;
  max: number;
  step: number;
}

export interface NumberSettings {
  range: NumberRange;
  segments: number;
}

export const NO_SEGMENTS = 0;

export type NumberFieldResults = Record<NumberField, Result<number>>;

export type NumberFieldExpressions = Record<NumberField, Result<Expression>>;

export function evaluateNumberFields(fields: NumberFieldExpressions, scope: Scope): NumberFieldResults {
  return {
    min: evaluateNumber(fields.min, scope),
    max: evaluateNumber(fields.max, scope),
    step: evaluateNumber(fields.step, scope),
    segments: evaluateNumber(fields.segments, scope),
  };
}

export function numberFieldErrors(fields: NumberFieldResults): Record<NumberField, ScriptError[]> {
  const { min, max, step, segments } = fields;
  return {
    min: min.ok ? [] : [min.error],
    max: !max.ok ? [max.error] : min.ok && max.value < min.value ? [scriptError("maxBelowMin", { min: formatValue(min.value) })] : [],
    step: !step.ok ? [step.error] : step.value <= 0 ? [scriptError("stepNotPositive", {})] : [],
    segments: !segments.ok ? [segments.error] : segments.value < 0 ? [scriptError("segmentsNegative", {})] : [],
  };
}

export function combineNumberFields(fields: NumberFieldResults): Result<NumberSettings> {
  const { min, max, step, segments } = fields;
  if (!min.ok) {
    return min;
  }
  if (!max.ok) {
    return max;
  }
  if (!step.ok) {
    return step;
  }
  if (!segments.ok) {
    return segments;
  }
  const errors = numberFieldErrors(fields);
  const [relationError] = [...errors.max, ...errors.step, ...errors.segments];
  return relationError === undefined
    ? success({ range: { min: min.value, max: max.value, step: step.value }, segments: segments.value })
    : failure(relationError);
}

export function evaluateNumber(parsed: Result<Expression>, scope: Scope): Result<number> {
  if (!parsed.ok) {
    return parsed;
  }
  const result = evaluateExpression(parsed.value, scope);
  if (!result.ok) {
    return result;
  }
  if (typeof result.value !== "number") {
    return failure(scriptError("expectedType", { expected: "number", actual: typeOf(result.value) }, parsed.value.span));
  }
  return success(result.value);
}
