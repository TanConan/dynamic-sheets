import { walkExpression, type Expression, type Span, type OptionEntry } from "@/script/ast";
import type { Template } from "@/script/template";
import { TABLE_TAB } from "@/script/values";

export interface ControlOptionPlace {
  control: string;
  option?: string;
}

export interface Occurrence {
  target: string;
  span: Span;
  expression: Span;
  controlOption?: ControlOptionPlace;
}

export function referenceTarget(tab: string, key: string) {
  return `#${tab}.${key}`;
}

export function tableColumnTarget(table: string, column: string | undefined) {
  return column === undefined ? `${referenceTarget(TABLE_TAB, table)}[]` : `${referenceTarget(TABLE_TAB, table)}.${column}`;
}

export function expressionOccurrences(expression: Expression, controlOption?: ControlOptionPlace, inBody = false): Occurrence[] {
  const occurrences: Occurrence[] = [];
  const place = controlOption === undefined ? {} : { controlOption };
  walkExpression(expression, (node) => {
    if (node.kind === "identifier") {
      if (inBody && node.sheet !== true) {
        return;
      }
      occurrences.push({ target: node.name, span: node.span, expression: expression.span, ...place });
    } else if (node.kind === "reference") {
      occurrences.push({ target: referenceTarget(node.tab, node.key), span: node.span, expression: expression.span, ...place });
    } else if (node.kind === "lookup") {
      occurrences.push(
        { target: referenceTarget(TABLE_TAB, node.table), span: node.tableSpan, expression: expression.span, ...place },
        ...[node.column, node.keyColumn].flatMap((column) =>
          column === undefined ? [] : [{ target: tableColumnTarget(node.table, column.name), span: column.span, expression: expression.span, ...place }],
        ),
        ...(node.keyColumn === undefined ? [{ target: tableColumnTarget(node.table, undefined), span: node.open, expression: expression.span, ...place }] : []),
      );
    }
  });
  return occurrences.sort((a, b) => a.span.start - b.span.start);
}

export function templateOccurrences(template: Template): Occurrence[] {
  return template.parts.flatMap((part) => {
    if (part.kind === "expression") {
      const { start, end } = part.expression.span;
      return [...expressionOccurrences(part.expression), ...optionOccurrences(part.options, template.source.slice(start, end).trim())];
    }
    if (part.kind === "declaration") {
      const { name, expression, options } = part.declaration;
      return [...expressionOccurrences(expression), ...optionOccurrences(options, name ?? template.source.slice(expression.span.start, expression.span.end))];
    }
    return [];
  });
}

function optionOccurrences(options: readonly OptionEntry[] = [], control: string): Occurrence[] {
  return options.flatMap((entry) => {
    if (entry.kind === "map") {
      return expressionOccurrences(entry.expression, { control });
    }
    return entry.value === undefined ? [] : expressionOccurrences(entry.value, { control, option: entry.name });
  });
}
