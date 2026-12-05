import { walkExpression, type Expression, type Span } from "@/script/ast";
import type { Template } from "@/script/template";

export interface ControlOptionPlace {
  control: string;
  option: string;
}

export interface Occurrence {
  name: string;
  span: Span;
  expression: Span;
  controlOption?: ControlOptionPlace;
}

export function expressionOccurrences(expression: Expression, controlOption?: ControlOptionPlace): Occurrence[] {
  const occurrences: Occurrence[] = [];
  walkExpression(expression, (node) => {
    if (node.kind === "identifier") {
      occurrences.push({ name: node.name, span: node.span, expression: expression.span, ...(controlOption === undefined ? {} : { controlOption }) });
    }
  });
  return occurrences.sort((a, b) => a.span.start - b.span.start);
}

export function templateOccurrences(template: Template): Occurrence[] {
  return template.parts.flatMap((part) => {
    if (part.kind === "expression") {
      return expressionOccurrences(part.expression);
    }
    if (part.kind === "declaration") {
      const { name, expression, options = [] } = part.declaration;
      return [
        ...expressionOccurrences(expression),
        ...options.flatMap((option) => (option.value === undefined ? [] : expressionOccurrences(option.value, { control: name, option: option.name }))),
      ];
    }
    return [];
  });
}
