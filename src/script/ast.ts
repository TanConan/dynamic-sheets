import type { ScriptError } from "@/script/errors";
import { STYLE_TAB, type Value } from "@/script/values";

export interface Span {
  start: number;
  end: number;
}

export type BinaryOperator = "+" | "-" | "*" | "/" | "%" | "==" | "!=" | "<" | "<=" | ">" | ">=" | "&&" | "||";

export type UnaryOperator = "!" | "-";

export type Expression =
  | { kind: "literal"; value: Value; span: Span }
  | { kind: "identifier"; name: string; span: Span; sheet?: true }
  | { kind: "reference"; tab: string; key: string; tabSpan: Span; keySpan: Span; span: Span }
  | {
      kind: "lookup";
      table: string;
      tableSpan: Span;
      keySpan: Span;
      column?: SpannedName;
      keyColumn?: SpannedName;
      key: Expression;
      open: Span;
      span: Span;
    }
  | { kind: "unary"; operator: UnaryOperator; operand: Expression; span: Span }
  | { kind: "binary"; operator: BinaryOperator; left: Expression; right: Expression; span: Span }
  | { kind: "conditional"; condition: Expression; consequent: Expression; alternate: Expression; span: Span }
  | { kind: "call"; name: string; arguments: Expression[]; span: Span }
  | { kind: "map"; entries: MapEntry[]; span: Span }
  | { kind: "access"; target: Expression; key: Expression; span: Span }
  | { kind: "template"; template: Template; span: Span };

export type TemplatePart =
  | { kind: "text"; text: string; span: Span }
  | { kind: "expression"; expression: Expression; options?: OptionEntry[]; span: Span }
  | { kind: "declaration"; declaration: Declaration; span: Span }
  | { kind: "invalid"; source: string; error: ScriptError; span: Span };

export interface Template {
  source: string;
  offset: number;
  parts: TemplatePart[];
}

export function templatePartExpressions(part: TemplatePart): Expression[] {
  if (part.kind === "expression") {
    return [part.expression, ...optionEntryExpressions(part.options)];
  }
  if (part.kind === "declaration") {
    return [part.declaration.expression, ...optionEntryExpressions(part.declaration.options)];
  }
  return [];
}

export interface SpannedName {
  name: string;
  span: Span;
}

export interface MapEntry {
  key: string;
  keySpan: Span;
  value: Expression;
}

export interface ValueOption {
  kind: "option";
  name: string;
  nameSpan: Span;
  value?: Expression;
  span: Span;
}

export interface OptionMap {
  kind: "map";
  expression: Expression;
  span: Span;
}

export type OptionEntry = ValueOption | OptionMap;

export interface NamedDeclaration {
  name: string;
  nameSpan: Span;
  expression: Expression;
  options?: OptionEntry[];
}

export interface AnonymousDeclaration {
  name?: undefined;
  nameSpan?: undefined;
  expression: Expression;
  options: OptionEntry[];
}

export type Declaration = NamedDeclaration | AnonymousDeclaration;

export interface FixedValue {
  value: Value;
  span: Span;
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

export interface Interpolation {
  expression: Expression;
  options?: OptionEntry[];
}

export function writtenOptions(entries: readonly OptionEntry[] = []): ValueOption[] {
  return entries.filter((entry): entry is ValueOption => entry.kind === "option");
}

export function optionEntryExpressions(entries: readonly OptionEntry[] = []): Expression[] {
  return entries.flatMap((entry) => (entry.kind === "map" ? [entry.expression] : entry.value === undefined ? [] : [entry.value]));
}

export function styleDependency(key: string) {
  return `#${STYLE_TAB}.${key}`;
}

export function collectDependencies(expression: Expression): string[] {
  const dependencies = new Set<string>();
  walkExpression(expression, (node) => {
    if (node.kind === "identifier") {
      dependencies.add(node.name);
    } else if (node.kind === "reference" && node.tab === STYLE_TAB) {
      dependencies.add(styleDependency(node.key));
    } else if (node.kind === "template") {
      for (const part of node.template.parts) {
        if (part.kind === "declaration" && part.declaration.name !== undefined) {
          dependencies.add(part.declaration.name);
        }
      }
    }
  });
  return [...dependencies];
}

export function walkExpression(expression: Expression, visit: (node: Expression) => void) {
  visit(expression);
  for (const child of childrenOf(expression)) {
    walkExpression(child, visit);
  }
}

function childrenOf(expression: Expression): Expression[] {
  switch (expression.kind) {
    case "literal":
    case "identifier":
    case "reference":
      return [];
    case "unary":
      return [expression.operand];
    case "binary":
      return [expression.left, expression.right];
    case "conditional":
      return [expression.condition, expression.consequent, expression.alternate];
    case "call":
      return expression.arguments;
    case "map":
      return expression.entries.map((entry) => entry.value);
    case "access":
      return [expression.target, expression.key];
    case "lookup":
      return [expression.key];
    case "template":
      return expression.template.parts.flatMap(templatePartExpressions);
  }
}

export type AssignmentOperator = "=" | "+=" | "-=" | "*=" | "/=";

export interface AssignmentTarget extends SpannedName {
  sheet: boolean;
}

export type FunctionLine =
  | { kind: "let"; name: SpannedName; value: Expression }
  | { kind: "assign"; target: AssignmentTarget; operator: AssignmentOperator; operatorSpan: Span; value: Expression }
  | { kind: "call"; name: SpannedName; arguments: Expression[] }
  | { kind: "if"; condition: Expression }
  | { kind: "else-if"; condition: Expression }
  | { kind: "else" }
  | { kind: "close" };

export interface Branch {
  condition: Expression;
  body: Statement[];
}

export type Statement = { span: Span; line: number } & (
  | { kind: "let"; name: SpannedName; value: Expression }
  | { kind: "assign"; target: AssignmentTarget; operator: AssignmentOperator; operatorSpan: Span; value: Expression }
  | { kind: "call"; name: SpannedName; arguments: Expression[] }
  | { kind: "if"; branches: Branch[]; otherwise?: Statement[] }
);

export function statementExpressions(statement: Statement): Expression[] {
  switch (statement.kind) {
    case "let":
    case "assign":
      return [statement.value];
    case "call":
      return statement.arguments;
    case "if":
      return statement.branches.map((branch) => branch.condition);
  }
}

export function walkStatements(statements: readonly Statement[], visit: (statement: Statement) => void) {
  for (const statement of statements) {
    visit(statement);
    if (statement.kind === "if") {
      statement.branches.forEach((branch) => walkStatements(branch.body, visit));
      walkStatements(statement.otherwise ?? [], visit);
    }
  }
}
