import type { Expression, Span } from "@/script/ast";
import { builtins } from "@/script/builtins";
import { capture, raise, type Result } from "@/script/errors";
import {
  concatenate,
  containsImage,
  hasMarkup,
  isMapValue,
  isReferenceTab,
  isReferenceValue,
  isStringValue,
  REFERENCE_TABS,
  referenceIn,
  referenceLiteral,
  referenceValue,
  typeOf,
  valuesEqual,
  type MapValue,
  type ReferenceTab,
  type Value,
} from "@/script/values";

export interface Scope {
  lookup(name: string): Result<Value> | undefined;
  hasResource(tab: ReferenceTab, key: string): boolean;
}

export function evaluateExpression(expression: Expression, scope: Scope): Result<Value> {
  return capture(() => evaluate(expression, scope));
}

function evaluate(expression: Expression, scope: Scope): Value {
  switch (expression.kind) {
    case "literal":
      return expression.value;
    case "identifier":
      return lookupVariable(expression.name, expression.span, scope);
    case "reference":
      return resolveReference(expression, scope);
    case "unary":
      return evaluateUnary(expression, scope);
    case "binary":
      return evaluateBinary(expression, scope);
    case "conditional":
      return expectBoolean(evaluate(expression.condition, scope), "?", expression.condition.span)
        ? evaluate(expression.consequent, scope)
        : evaluate(expression.alternate, scope);
    case "call":
      return evaluateCall(expression, scope);
    case "map":
      return new Map(expression.entries.map((entry) => [entry.key, evaluate(entry.value, scope)]));
    case "access":
      return evaluateAccess(expression, scope);
  }
}

function evaluateAccess(expression: Extract<Expression, { kind: "access" }>, scope: Scope): Value {
  const target = expectMap(evaluate(expression.target, scope), expression.target.span);
  const key = evaluate(expression.key, scope);
  if (hasMarkup(key)) {
    return raise("markupAsKey", {}, expression.key.span);
  }
  const reference = referenceIn(key);
  if (reference !== undefined) {
    return raise("referenceAsText", { reference: referenceLiteral(reference) }, expression.key.span);
  }
  if (typeof key !== "string") {
    return raise("typeMismatch", { operator: "[]", expected: "string", actual: typeOf(key) }, expression.key.span);
  }
  const value = target.get(key);
  return value === undefined ? raise("unknownKey", { key }, expression.key.span) : value;
}

function resolveReference(expression: Extract<Expression, { kind: "reference" }>, scope: Scope): Value {
  const { tab, key } = expression;
  if (!isReferenceTab(tab)) {
    return raise("unknownResourceTab", { tab, tabs: REFERENCE_TABS.map((known) => `#${known}`).join(", ") }, expression.tabSpan);
  }
  if (!scope.hasResource(tab, key)) {
    return raise("unknownResource", { tab, key }, expression.span);
  }
  return referenceValue(tab, key);
}

function lookupVariable(name: string, span: Span, scope: Scope): Value {
  const result = scope.lookup(name);
  if (result === undefined) {
    return raise("unknownVariable", { name }, span);
  }
  if (!result.ok) {
    return raise("dependencyError", { name }, span);
  }
  return result.value;
}

function evaluateUnary(expression: Extract<Expression, { kind: "unary" }>, scope: Scope): Value {
  const operand = evaluate(expression.operand, scope);
  return expression.operator === "!" ? !expectBoolean(operand, "!", expression.operand.span) : -expectNumber(operand, "-", expression.operand.span);
}

type BinaryExpression = Extract<Expression, { kind: "binary" }>;

function evaluateBinary(expression: BinaryExpression, scope: Scope): Value {
  const { operator, left: leftExpression, right: rightExpression } = expression;

  if (operator === "&&" || operator === "||") {
    const left = expectBoolean(evaluate(leftExpression, scope), operator, leftExpression.span);
    if (operator === "&&" ? !left : left) {
      return left;
    }
    return expectBoolean(evaluate(rightExpression, scope), operator, rightExpression.span);
  }

  const left = evaluate(leftExpression, scope);
  const right = evaluate(rightExpression, scope);

  switch (operator) {
    case "==":
      return valuesEqual(left, right);
    case "!=":
      return !valuesEqual(left, right);
    case "+":
      if (concatenates(left) || concatenates(right)) {
        rejectImage(left, leftExpression.span);
        rejectImage(right, rightExpression.span);
        return concatenate(left, right);
      }
      return arithmetic(expression, left, right, (a, b) => a + b);
    case "-":
      return arithmetic(expression, left, right, (a, b) => a - b);
    case "*":
      return arithmetic(expression, left, right, (a, b) => a * b);
    case "/":
      return arithmetic(expression, left, right, (a, b) => a / b, true);
    case "%":
      return arithmetic(expression, left, right, (a, b) => a % b, true);
    case "<":
      return compare(expression, left, right, (a, b) => a < b);
    case "<=":
      return compare(expression, left, right, (a, b) => a <= b);
    case ">":
      return compare(expression, left, right, (a, b) => a > b);
    case ">=":
      return compare(expression, left, right, (a, b) => a >= b);
  }
}

function arithmetic(expression: BinaryExpression, left: Value, right: Value, operation: (a: number, b: number) => number, rejectZeroDivisor = false) {
  const a = expectNumber(left, expression.operator, expression.left.span);
  const b = expectNumber(right, expression.operator, expression.right.span);
  if (rejectZeroDivisor && b === 0) {
    return raise("divisionByZero", {}, expression.span);
  }
  return expectFinite(operation(a, b), expression.span);
}

function compare(expression: BinaryExpression, left: Value, right: Value, comparison: (a: number, b: number) => boolean) {
  return comparison(expectNumber(left, expression.operator, expression.left.span), expectNumber(right, expression.operator, expression.right.span));
}

function evaluateCall(expression: Extract<Expression, { kind: "call" }>, scope: Scope): Value {
  const { name, span } = expression;
  const builtin = builtins.get(name);
  if (builtin === undefined) {
    return raise("unknownFunction", { name }, span);
  }

  const args = expression.arguments.map((argument) => {
    const value = evaluate(argument, scope);
    if (typeof value !== "number") {
      return raise("invalidArgumentType", { name, expected: "number", actual: typeOf(value) }, argument.span);
    }
    return value;
  });

  if (builtin.arity === "variadic") {
    if (args.length === 0) {
      return raise("tooFewArguments", { name, minimum: 1 }, span);
    }
    return builtin.evaluate(args);
  }

  const [value] = args;
  if (value === undefined || args.length !== 1) {
    return raise("invalidArgumentCount", { name, expected: 1 }, span);
  }
  return builtin.evaluate(value);
}

function rejectImage(value: Value, span: Span) {
  if (containsImage(value)) {
    raise("imageNotJoinable", {}, span);
  }
}

function concatenates(value: Value) {
  return isStringValue(value) || isReferenceValue(value);
}

function expectNumber(value: Value, operator: string, span: Span): number {
  if (typeof value !== "number") {
    return raise("typeMismatch", { operator, expected: "number", actual: typeOf(value) }, span);
  }
  return value;
}

function expectMap(value: Value, span: Span): MapValue {
  if (!isMapValue(value)) {
    return raise("expectedType", { expected: "map", actual: typeOf(value) }, span);
  }
  return value;
}

function expectBoolean(value: Value, operator: string, span: Span): boolean {
  if (typeof value !== "boolean") {
    return raise("typeMismatch", { operator, expected: "boolean", actual: typeOf(value) }, span);
  }
  return value;
}

function expectFinite(value: number, span: Span): number {
  if (!Number.isFinite(value)) {
    return raise("invalidNumber", {}, span);
  }
  return value;
}
