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
  | { kind: "unary"; operator: UnaryOperator; operand: Expression; span: Span }
  | { kind: "binary"; operator: BinaryOperator; left: Expression; right: Expression; span: Span }
  | { kind: "conditional"; condition: Expression; consequent: Expression; alternate: Expression; span: Span }
  | { kind: "call"; name: string; arguments: Expression[]; span: Span };

export interface DeclarationOption {
  name: string;
  nameSpan: Span;
  value?: Expression;
  span: Span;
}

export interface Declaration {
  name: string;
  nameSpan: Span;
  expression: Expression;
  options?: DeclarationOption[];
}

export function collectIdentifiers(expression: Expression): string[] {
  const identifiers = new Set<string>();
  visitIdentifiers(expression, identifiers);
  return [...identifiers];
}

function visitIdentifiers(expression: Expression, identifiers: Set<string>) {
  switch (expression.kind) {
    case "literal":
      return;
    case "identifier":
      identifiers.add(expression.name);
      return;
    case "unary":
      visitIdentifiers(expression.operand, identifiers);
      return;
    case "binary":
      visitIdentifiers(expression.left, identifiers);
      visitIdentifiers(expression.right, identifiers);
      return;
    case "conditional":
      visitIdentifiers(expression.condition, identifiers);
      visitIdentifiers(expression.consequent, identifiers);
      visitIdentifiers(expression.alternate, identifiers);
      return;
    case "call":
      expression.arguments.forEach((argument) => visitIdentifiers(argument, identifiers));
      return;
  }
}
