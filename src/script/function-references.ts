import { statementExpressions, walkExpression, walkStatements, type Expression, type Span, type Statement } from "@/script/ast";
import { calledFunctions } from "@/script/function-check";
import { parseFunctionBody, type ParsedBody } from "@/script/function-body";
import { applyEdits, renameEdits, renamedVariable, type Edit, type Rename } from "@/script/rename";
import { expressionOccurrences, referenceTarget, type Occurrence } from "@/script/uses";

export const FUNCTION_TAB = "function";

export type BodyRename =
  | Rename
  | { kind: "functions"; names: ReadonlyMap<string, string> }
  | { kind: "parameters"; names: ReadonlyMap<string, string> }
  | { kind: "call-arguments"; function: string; order: readonly number[] };

export function functionTarget(name: string) {
  return referenceTarget(FUNCTION_TAB, name);
}

export function functionBodyOccurrences(body: ParsedBody): Occurrence[] {
  const occurrences: Occurrence[] = [];
  walkStatements(body.statements, (statement) => {
    const line = statement.span;
    if (statement.kind === "assign" && statement.target.sheet) {
      occurrences.push({ target: statement.target.name, span: statement.target.span, expression: line });
    }
    if (statement.kind === "call") {
      occurrences.push({ target: functionTarget(statement.name.name), span: statement.name.span, expression: line });
    }
    for (const expression of statementExpressions(statement)) {
      occurrences.push(...expressionOccurrences(expression, undefined, true).map((occurrence) => ({ ...occurrence, expression: line })));
    }
  });
  return occurrences.sort((a, b) => a.span.start - b.span.start);
}

export function referencedInBody(source: string): Occurrence[] {
  return functionBodyOccurrences(parseFunctionBody(source)).filter((occurrence) => occurrence.target.startsWith("#"));
}

export function renameInFunctionBody(source: string, rename: BodyRename): string {
  const body = parseFunctionBody(source);
  const edits: Edit[] = [];
  walkStatements(body.statements, (statement) => {
    edits.push(...statementEdits(source, statement, rename));
  });
  return applyEdits(source, edits);
}

function statementEdits(source: string, statement: Statement, rename: BodyRename): Edit[] {
  switch (rename.kind) {
    case "functions":
      return statement.kind === "call" ? renamedSpan(statement.name.span, rename.names.get(statement.name.name)) : [];
    case "parameters":
      return [
        ...(statement.kind === "assign" && !statement.target.sheet ? renamedSpan(statement.target.span, rename.names.get(statement.target.name)) : []),
        ...statementExpressions(statement).flatMap((expression) => parameterEdits(expression, rename.names)),
      ];
    case "call-arguments":
      return statement.kind === "call" && statement.name.name === rename.function ? reorderedArguments(source, statement, rename.order) : [];
    default:
      return [
        ...(statement.kind === "assign" && statement.target.sheet ? renamedSpan(statement.target.span, renamedVariable(rename, statement.target.name)) : []),
        ...statementExpressions(statement).flatMap((expression) => renameEdits(expression, rename, true)),
      ];
  }
}

function renamedSpan(span: Span, renamed: string | undefined): Edit[] {
  return renamed === undefined ? [] : [{ span, text: renamed }];
}

function parameterEdits(expression: Expression, names: ReadonlyMap<string, string>): Edit[] {
  const edits: Edit[] = [];
  walkExpression(expression, (node) => {
    if (node.kind === "identifier" && node.sheet !== true) {
      edits.push(...renamedSpan(node.span, names.get(node.name)));
    }
  });
  return edits;
}

function reorderedArguments(source: string, statement: Extract<Statement, { kind: "call" }>, order: readonly number[]): Edit[] {
  const open = source.indexOf("(", statement.name.span.end);
  const close = source.lastIndexOf(")", statement.span.end);
  if (open === -1 || close < open) {
    return [];
  }
  const texts = statement.arguments.map((argument) => source.slice(argument.span.start, argument.span.end));
  const reordered = order.flatMap((index) => texts[index] ?? []);
  return [{ span: { start: open + 1, end: close }, text: reordered.join(", ") }];
}

export function calledFunctionNames(source: string): string[] {
  return [...new Set(calledFunctions(parseFunctionBody(source).statements).map((call) => call.name.name))];
}
