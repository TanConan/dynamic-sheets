import { walkExpression, type Expression, type Span } from "@/script/ast";
import { sourceLiteral } from "@/script/controls";
import { parseExpressionField, parseTemplate, templateExpressions, type TemplateOptions } from "@/script/template";

export type Rename = { kind: "variable"; from: string; to: string } | { kind: "choice-key"; variable: string; from: string; to: string };

interface Edit {
  span: Span;
  text: string;
}

export function renameInTemplate(source: string, options: TemplateOptions, rename: Rename): string {
  const expressions = templateExpressions(parseTemplate(source, options));
  return applyEdits(
    source,
    expressions.flatMap((expression) => renameEdits(expression, rename)),
  );
}

export function renameInExpressionField(source: string, rename: Rename): string {
  const parsed = parseExpressionField(source);
  return parsed.ok ? applyEdits(source, renameEdits(parsed.value, rename)) : source;
}

function renameEdits(expression: Expression, rename: Rename): Edit[] {
  const edits: Edit[] = [];
  walkExpression(expression, (node) => {
    if (rename.kind === "variable" && node.kind === "identifier" && node.name === rename.from) {
      edits.push({ span: node.span, text: rename.to });
    }
    if (rename.kind === "choice-key" && node.kind === "binary" && (node.operator === "==" || node.operator === "!=")) {
      const pairs = [
        [node.left, node.right],
        [node.right, node.left],
      ] as const;
      for (const [literal, other] of pairs) {
        if (literal.kind === "literal" && literal.value === rename.from && other.kind === "identifier" && other.name === rename.variable) {
          edits.push({ span: literal.span, text: sourceLiteral(rename.to) });
        }
      }
    }
  });
  return edits;
}

function applyEdits(source: string, edits: readonly Edit[]) {
  return edits
    .toSorted((a, b) => b.span.start - a.span.start)
    .reduce((text, edit) => text.slice(0, edit.span.start) + edit.text + text.slice(edit.span.end), source);
}
