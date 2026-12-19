import type { Expression, Span } from "@/script/ast";
import { builtins, RANDOM_FUNCTION } from "@/script/builtins";
import { capture, raise, ScriptException, type Result } from "@/script/errors";
import { parseTemplateCell, renderTemplateToValue, templateStringValue } from "@/script/template";
import { isReferenceColumnType, matchingRowIndex, type LookupTable, type TableCell } from "@/script/tables";
import {
  concatenate,
  containsImage,
  containsTable,
  hasMarkup,
  isMapValue,
  isReferenceTab,
  isReferenceValue,
  isStringValue,
  RESOURCE_REFERENCE_TABS,
  referenceIn,
  referenceLiteral,
  referenceValue,
  sourceLiteral,
  STYLE_TAB,
  TABLE_TAB,
  typeOf,
  valuesEqual,
  type MapValue,
  type ReferenceTab,
  type Value,
} from "@/script/values";

export interface Scope {
  lookup(name: string): Result<Value> | undefined;
  lookupSheet?(name: string): Result<Value> | undefined;
  random?(): number;
  hasResource(tab: ReferenceTab, key: string): boolean;
  tableOf(key: string): LookupTable | undefined;
  styleOf?(key: string): Result<Value> | undefined;
}

export function evaluateExpression(expression: Expression, scope: Scope): Result<Value> {
  return capture(() => evaluate(expression, scope));
}

function evaluate(expression: Expression, scope: Scope): Value {
  switch (expression.kind) {
    case "literal":
      return expression.value;
    case "identifier":
      return lookupVariable(expression.name, expression.span, expression.sheet === true ? scope.lookupSheet?.bind(scope) : scope.lookup.bind(scope));
    case "reference":
      return resolveReference(expression, scope);
    case "lookup":
      return evaluateLookup(expression, scope);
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
    case "template":
      return evaluateTemplateString(expression, scope);
  }
}

function evaluateTemplateString(expression: Extract<Expression, { kind: "template" }>, scope: Scope): Value {
  const result = templateStringValue(expression.template, scope);
  if (!result.ok) {
    throw new ScriptException(result.error);
  }
  return result.value;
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
  if (tab === STYLE_TAB) {
    return resolveStyle(key, expression.span, scope);
  }
  if (!isReferenceTab(tab)) {
    return raise("unknownResourceTab", { tab, tabs: RESOURCE_REFERENCE_TABS.map((known) => `#${known}`).join(", ") }, expression.tabSpan);
  }
  if (!scope.hasResource(tab, key)) {
    return raise("unknownResource", { tab, key }, expression.span);
  }
  return referenceValue(tab, key);
}

function resolveStyle(key: string, span: Span, scope: Scope): Value {
  const style = scope.styleOf?.(key);
  if (style === undefined) {
    return raise("unknownResource", { tab: STYLE_TAB, key }, span);
  }
  return style.ok ? style.value : raise("styleHasErrors", { key }, span);
}

type LookupExpression = Extract<Expression, { kind: "lookup" }>;

function evaluateLookup(expression: LookupExpression, scope: Scope): Value {
  const { table: tableKey } = expression;
  const table = scope.tableOf(tableKey);
  if (table === undefined) {
    return raise("unknownResource", { tab: TABLE_TAB, key: tableKey }, expression.tableSpan);
  }
  const keyIndex = expression.keyColumn === undefined ? 0 : columnIndex(table, tableKey, expression.keyColumn.name, expression.keyColumn.span);
  const valueIndex = expression.column === undefined ? undefined : columnIndex(table, tableKey, expression.column.name, expression.column.span);
  const keyColumn = table.columns[keyIndex];
  const value = evaluate(expression.key, scope);
  if (keyColumn === undefined) {
    return raise("noTableRow", { table: tableKey, value: sourceLiteral(value) }, expression.key.span);
  }
  if (table.matching === "threshold") {
    if (keyColumn.type !== "number") {
      return raise("thresholdNeedsNumbers", { table: tableKey, column: keyColumn.key }, expression.keyColumn?.span ?? expression.tableSpan);
    }
    expectNumber(value, "[]", expression.key.span);
  }
  const keyOf = (cell: TableCell) => (cell === null ? undefined : comparableCell(keyColumn.type, cell));
  const rowIndex = matchingRowIndex(table, keyIndex, keyOf, value);
  const row = rowIndex === undefined ? undefined : table.rows[rowIndex];
  if (row === undefined) {
    return raise("noTableRow", { table: tableKey, value: sourceLiteral(value) }, expression.key.span);
  }
  if (valueIndex === undefined) {
    return new Map(
      table.columns.flatMap((column, index) => {
        const cell = row[index] ?? null;
        return cell === null ? [] : [[column.key, cellValue(column.type, cell, scope, expression.span)] as const];
      }),
    );
  }
  const column = table.columns[valueIndex];
  const cell = row[valueIndex] ?? null;
  if (column === undefined || cell === null) {
    return raise("emptyTableCell", { table: tableKey, column: column?.key ?? "" }, expression.column?.span ?? expression.span);
  }
  return cellValue(column.type, cell, scope, expression.span);
}

function columnIndex(table: LookupTable, tableKey: string, column: string, span: Span) {
  const index = table.columns.findIndex((candidate) => candidate.key === column);
  return index === -1 ? raise("unknownTableColumn", { table: tableKey, column }, span) : index;
}

function comparableCell(type: LookupTable["columns"][number]["type"], cell: Exclude<TableCell, null>): Value {
  return isReferenceColumnType(type) && typeof cell === "string" ? referenceValue(type, cell) : cell;
}

function cellValue(type: LookupTable["columns"][number]["type"], cell: Exclude<TableCell, null>, scope: Scope, span: Span): Value {
  if (type === "template" && typeof cell === "string") {
    const result = renderTemplateToValue(parseTemplateCell(cell), scope);
    if (!result.ok) {
      throw new ScriptException({ ...result.error, span });
    }
    return result.value;
  }
  if (!isReferenceColumnType(type) || typeof cell !== "string") {
    return cell;
  }
  return scope.hasResource(type, cell) ? referenceValue(type, cell) : raise("unknownResource", { tab: type, key: cell }, span);
}

function lookupVariable(name: string, span: Span, lookup: Scope["lookup"] | undefined): Value {
  if (lookup === undefined) {
    return raise("sheetVariableOutsideFunction", {}, span);
  }
  const result = lookup(name);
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
      if (isMapValue(left) && isMapValue(right)) {
        return new Map([...left, ...right]);
      }
      if (concatenates(left) || concatenates(right)) {
        rejectUnjoinable(left, leftExpression.span);
        rejectUnjoinable(right, rightExpression.span);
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
  if (name === RANDOM_FUNCTION) {
    return evaluateRandom(expression, scope);
  }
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

function evaluateRandom(expression: Extract<Expression, { kind: "call" }>, scope: Scope): Value {
  const { name, span } = expression;
  if (scope.random === undefined) {
    return raise("randomOutsideFunction", {}, span);
  }
  const [minimum, maximum] = expression.arguments.map((argument) => {
    const value = evaluate(argument, scope);
    return typeof value === "number" ? value : raise("invalidArgumentType", { name, expected: "number", actual: typeOf(value) }, argument.span);
  });
  if (minimum === undefined || maximum === undefined || expression.arguments.length !== 2) {
    return raise("invalidArgumentCount", { name, expected: 2 }, span);
  }
  const low = Math.ceil(minimum);
  const high = Math.floor(maximum);
  if (high < low) {
    return raise("maxBelowMin", { min: String(low) }, span);
  }
  return low + Math.floor(scope.random() * (high - low + 1));
}

function rejectUnjoinable(value: Value, span: Span) {
  if (containsImage(value)) {
    raise("imageNotJoinable", {}, span);
  }
  if (containsTable(value)) {
    raise("tableNotJoinable", {}, span);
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
