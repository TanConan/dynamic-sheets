import { walkExpression, type Expression, type NamedDeclaration, type Span } from "@/script/ast";
import { sourceLiteral, TABLE_TAB } from "@/script/values";
import { parseExpressionField, parseTemplate, templateDeclarations, templateExpressions, type TemplateOptions } from "@/script/template";

export type Rename =
  | { kind: "variable"; from: string; to: string }
  | { kind: "variables"; names: ReadonlyMap<string, string> }
  | { kind: "choice-key"; variable: string; from: string; to: string }
  | { kind: "references"; tab: string; names: ReadonlyMap<string, string> }
  | { kind: "table-columns"; table: string; names: ReadonlyMap<string, string>; firstColumn?: string };

export interface Edit {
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

export function renameEdits(expression: Expression, rename: Rename, inBody = false): Edit[] {
  const edits: Edit[] = [];
  const isVariable = (node: Expression) => node.kind === "identifier" && (!inBody || node.sheet === true);
  walkExpression(expression, (node) => {
    const renamed = node.kind === "identifier" && isVariable(node) ? renamedVariable(rename, node.name) : undefined;
    if (renamed !== undefined) {
      edits.push({ span: { start: node.span.end - (node.kind === "identifier" ? node.name.length : 0), end: node.span.end }, text: renamed });
    }
    if (node.kind === "reference" && rename.kind === "references" && node.tab === rename.tab) {
      const renamedKey = rename.names.get(node.key);
      if (renamedKey !== undefined) {
        edits.push({ span: node.keySpan, text: renamedKey });
      }
    }
    if (node.kind === "lookup") {
      edits.push(...lookupEdits(node, rename));
    }
    if (rename.kind === "choice-key" && node.kind === "binary" && (node.operator === "==" || node.operator === "!=")) {
      const pairs = [
        [node.left, node.right],
        [node.right, node.left],
      ] as const;
      for (const [literal, other] of pairs) {
        if (literal.kind === "literal" && literal.value === rename.from && other.kind === "identifier" && isVariable(other) && other.name === rename.variable) {
          edits.push({ span: literal.span, text: sourceLiteral(rename.to) });
        }
      }
    }
  });
  return edits;
}

function lookupEdits(node: Extract<Expression, { kind: "lookup" }>, rename: Rename): Edit[] {
  if (rename.kind === "references") {
    const renamedTable = rename.tab === TABLE_TAB ? rename.names.get(node.table) : undefined;
    return renamedTable === undefined ? [] : [{ span: node.keySpan, text: renamedTable }];
  }
  if (rename.kind !== "table-columns" || rename.table !== node.table) {
    return [];
  }
  const columnEdits = [node.column, node.keyColumn].flatMap((column) => {
    const renamed = column === undefined ? undefined : rename.names.get(column.name);
    return column === undefined || renamed === undefined ? [] : [{ span: column.span, text: renamed }];
  });
  const firstColumn = node.keyColumn === undefined ? rename.firstColumn : undefined;
  return firstColumn === undefined ? columnEdits : [...columnEdits, { span: { start: node.open.end, end: node.open.end }, text: `${firstColumn}: ` }];
}

function declarationEdits(declarations: readonly NamedDeclaration[], names: ReadonlyMap<string, string>): Edit[] {
  return declarations.flatMap((declaration) => {
    const renamed = names.get(declaration.name);
    return renamed === undefined ? [] : [{ span: declaration.nameSpan, text: renamed }];
  });
}

export function renamedVariable(rename: Rename, name: string) {
  if (rename.kind === "variable") {
    return name === rename.from ? rename.to : undefined;
  }
  return rename.kind === "variables" ? rename.names.get(name) : undefined;
}

export function applyEdits(source: string, edits: readonly Edit[]) {
  return edits
    .toSorted((a, b) => b.span.start - a.span.start)
    .reduce((text, edit) => text.slice(0, edit.span.start) + edit.text + text.slice(edit.span.end), source);
}
