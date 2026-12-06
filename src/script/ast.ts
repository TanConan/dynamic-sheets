import type { Value } from "@/script/values";

export interface Span {
  start: number;
  end: number;
}

export type BinaryOperator = "+" | "-" | "*" | "/" | "%" | "==" | "!=" | "<" | "<=" | ">" | ">=" | "&&" | "||";

export type UnaryOperator = "!" | "-";

export type Expression =
  | { kind: "literal"; value: Value; span: Span }
  | { kind: "identifier"; name: string; span: Span }
  | { kind: "reference"; tab: string; key: string; tabSpan: Span; keySpan: Span; span: Span }
  | { kind: "unary"; operator: UnaryOperator; operand: Expression; span: Span }
  | { kind: "binary"; operator: BinaryOperator; left: Expression; right: Expression; span: Span }
  | { kind: "conditional"; condition: Expression; consequent: Expression; alternate: Expression; span: Span }
  | { kind: "call"; name: string; arguments: Expression[]; span: Span }
  | { kind: "map"; entries: MapEntry[]; span: Span }
  | { kind: "access"; target: Expression; key: Expression; span: Span };

export interface MapEntry {
  key: string;
  keySpan: Span;
  value: Expression;
}

export interface ValueOption {
  name: string;
  nameSpan: Span;
  value?: Expression;
  span: Span;
}

export interface Declaration {
  name: string;
  nameSpan: Span;
  expression: Expression;
  options?: ValueOption[];
}

export interface Interpolation {
  expression: Expression;
  options?: ValueOption[];
}

export function collectIdentifiers(expression: Expression): string[] {
  const identifiers = new Set<string>();
  walkExpression(expression, (node) => {
    if (node.kind === "identifier") {
      identifiers.add(node.name);
    }
  });
  return [...identifiers];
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
  }
}
