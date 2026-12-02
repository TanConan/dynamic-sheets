import type { Expression } from "@/script/ast";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { formatValue, typeOf } from "@/script/values";

export type RangeField = "min" | "max" | "step";

export interface NumberRange {
  min: number;
  max: number;
  step: number;
}

export type RangeFieldResults = Record<RangeField, Result<number>>;

export type RangeFieldExpressions = Record<RangeField, Result<Expression>>;

export function evaluateRangeFields(range: RangeFieldExpressions, scope: Scope): RangeFieldResults {
  return { min: evaluateNumber(range.min, scope), max: evaluateNumber(range.max, scope), step: evaluateNumber(range.step, scope) };
}

export function rangeFieldErrors(fields: RangeFieldResults): Record<RangeField, ScriptError[]> {
  const { min, max, step } = fields;
  return {
    min: min.ok ? [] : [min.error],
    max: !max.ok ? [max.error] : min.ok && max.value < min.value ? [scriptError("maxBelowMin", { min: formatValue(min.value) })] : [],
    step: !step.ok ? [step.error] : step.value <= 0 ? [scriptError("stepNotPositive", {})] : [],
  };
}

export function combineRange(fields: RangeFieldResults): Result<NumberRange> {
  const { min, max, step } = fields;
  if (!min.ok) {
    return min;
  }
  if (!max.ok) {
    return max;
  }
  if (!step.ok) {
    return step;
  }
  const errors = rangeFieldErrors(fields);
  const [relationError] = [...errors.max, ...errors.step];
  return relationError === undefined ? success({ min: min.value, max: max.value, step: step.value }) : failure(relationError);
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
