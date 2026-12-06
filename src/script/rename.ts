import { walkExpression, type Declaration, type Expression, type Span } from "@/script/ast";
import { sourceLiteral } from "@/script/values";
import { parseExpressionField, parseTemplate, templateDeclarations, templateExpressions, type TemplateOptions } from "@/script/template";

export type Rename =
  | { kind: "variable"; from: string; to: string }
  | { kind: "variables"; names: ReadonlyMap<string, string> }
  | { kind: "choice-key"; variable: string; from: string; to: string }
  | { kind: "references"; tab: string; names: ReadonlyMap<string, string> };

interface Edit {
  span: Span;
  text: string;
}

export function renameInTemplate(source: string, options: TemplateOptions, rename: Rename): string {
  const template = parseTemplate(source, options);
  return applyEdits(source, [
    ...templateExpressions(template).flatMap((expression) => renameEdits(expression, rename)),
    ...(rename.kind === "variables" ? declarationEdits(templateDeclarations(template), rename.names) : []),
  ]);
}

export function declaredNames(source: string): string[] {
  return templateDeclarations(parseTemplate(source, { allowDeclarations: true })).map((declaration) => declaration.name);
}

export function renameInExpressionField(source: string, rename: Rename): string {
  const parsed = parseExpressionField(source);
  return parsed.ok ? applyEdits(source, renameEdits(parsed.value, rename)) : source;
}

function renameEdits(expression: Expression, rename: Rename): Edit[] {
  const edits: Edit[] = [];
  walkExpression(expression, (node) => {
    const renamed = node.kind === "identifier" ? renamedVariable(rename, node.name) : undefined;
    if (renamed !== undefined) {
      edits.push({ span: node.span, text: renamed });
    }
    if (node.kind === "reference" && rename.kind === "references" && node.tab === rename.tab) {
      const renamedKey = rename.names.get(node.key);
      if (renamedKey !== undefined) {
        edits.push({ span: node.keySpan, text: renamedKey });
      }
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

function declarationEdits(declarations: readonly Declaration[], names: ReadonlyMap<string, string>): Edit[] {
  return declarations.flatMap((declaration) => {
    const renamed = names.get(declaration.name);
    return renamed === undefined ? [] : [{ span: declaration.nameSpan, text: renamed }];
  });
}

function renamedVariable(rename: Rename, name: string) {
  if (rename.kind === "variable") {
    return name === rename.from ? rename.to : undefined;
  }
  return rename.kind === "variables" ? rename.names.get(name) : undefined;
}

function applyEdits(source: string, edits: readonly Edit[]) {
  return edits
    .toSorted((a, b) => b.span.start - a.span.start)
    .reduce((text, edit) => text.slice(0, edit.span.start) + edit.text + text.slice(edit.span.end), source);
}
