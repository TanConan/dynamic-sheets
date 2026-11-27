import { builtins } from "@/script/builtins";
import { tagAt } from "@/script/template";

export type CompletionMode = "template" | "expression";

export type CompletionKind = "expression" | "declaration" | "variable" | "function" | "boolean" | "option";

export interface CompletionVariable {
  name: string;
  detail: string;
  options: readonly string[];
}

export interface CompletionRequest {
  source: string;
  caret: number;
  mode: CompletionMode;
  allowDeclarations: boolean;
  explicit: boolean;
  typed?: string | null;
}

export interface CompletionItem {
  kind: CompletionKind;
  label: string;
  detail?: string;
  insert: string;
  caret: number;
}

export interface Completion {
  from: number;
  to: number;
  items: CompletionItem[];
}

const IDENTIFIER_BEFORE = /[A-Za-z_][A-Za-z0-9_]*$/;
const IDENTIFIER_AFTER = /^[A-Za-z0-9_]*/;
const IDENTIFIER_CHAR = /^[A-Za-z0-9_]$/;
const COMPARISON_BEFORE = /([A-Za-z_][A-Za-z0-9_]*)\s*[!=]=\s*$/;

export function complete(request: CompletionRequest, variables: readonly CompletionVariable[]): Completion | undefined {
  const { source, caret, mode } = request;
  const tag = tagAt(source, caret);

  if (tag.kind === "tag") {
    return tag.sigil === "@" && !hasAssignment(source.slice(tag.contentStart, caret)) ? undefined : completeExpression(request, tag.contentStart, variables);
  }
  return mode === "expression" ? completeExpression(request, 0, variables) : completeText(request, variables);
}

function completeText(request: CompletionRequest, variables: readonly CompletionVariable[]): Completion | undefined {
  const { source, caret, typed, explicit, allowDeclarations } = request;

  if (!explicit) {
    const sigil = typed === "$" || (typed === "@" && allowDeclarations) ? typed : undefined;
    if (sigil === undefined || source.charAt(caret - 1) !== sigil || source.charAt(caret - 2) === "\\") {
      return undefined;
    }
    return { from: caret - 1, to: caret, items: [bracketItem(sigil)] };
  }

  const prefix = IDENTIFIER_BEFORE.exec(source.slice(0, caret))?.[0] ?? "";
  const brackets = prefix === "" ? [bracketItem("$"), ...(allowDeclarations ? [bracketItem("@")] : [])] : [];
  const wrapped = variables.map((variable): CompletionItem => {
    const insert = `\${${variable.name}}`;
    return { kind: "variable", label: variable.name, detail: variable.detail, insert, caret: insert.length };
  });
  return result(caret - prefix.length, caret, [...brackets, ...filterByPrefix(wrapped, prefix)]);
}

function completeExpression(request: CompletionRequest, contentStart: number, variables: readonly CompletionVariable[]): Completion | undefined {
  const { source, caret, explicit, typed } = request;
  const content = source.slice(contentStart, caret);
  const stringStart = openStringStart(content);

  if (stringStart !== undefined) {
    const keys = optionKeysBefore(content.slice(0, stringStart), variables);
    if (keys === undefined) {
      return undefined;
    }
    const prefix = content.slice(stringStart + 1);
    const closingQuote = source.indexOf('"', caret);
    const lineEnd = source.indexOf("\n", caret);
    const hasClosingQuote = closingQuote !== -1 && (lineEnd === -1 || closingQuote < lineEnd);
    const items = keys.map((key): CompletionItem => {
      const insert = hasClosingQuote ? key : `${key}"`;
      return { kind: "option", label: key, insert, caret: key.length + 1 };
    });
    const from = contentStart + stringStart + 1;
    return result(from, hasClosingQuote ? closingQuote : caret, filterByPrefix(items, prefix, !explicit));
  }

  const prefix = IDENTIFIER_BEFORE.exec(content)?.[0] ?? "";
  const from = caret - prefix.length;
  const to = caret + (IDENTIFIER_AFTER.exec(source.slice(caret))?.[0].length ?? 0);

  if (prefix === "") {
    const keys = optionKeysBefore(content, variables);
    if (keys !== undefined && (explicit || typed === " " || typed === "=")) {
      return result(
        from,
        to,
        keys.map((key): CompletionItem => ({ kind: "option", label: `"${key}"`, insert: `"${key}"`, caret: key.length + 2 })),
      );
    }
    if (!explicit) {
      return undefined;
    }
  } else if (!explicit && (typed == null || !IDENTIFIER_CHAR.test(typed))) {
    return undefined;
  }

  return result(from, to, filterByPrefix(nameItems(variables), prefix, !explicit));
}

function nameItems(variables: readonly CompletionVariable[]): CompletionItem[] {
  const variableItems = variables.map((variable): CompletionItem => ({
    kind: "variable",
    label: variable.name,
    detail: variable.detail,
    insert: variable.name,
    caret: variable.name.length,
  }));
  const functionItems = [...builtins].map(([name, builtin]): CompletionItem => ({
    kind: "function",
    label: name,
    detail: builtin.arity === "unary" ? `${name}(x)` : `${name}(a, b, …)`,
    insert: `${name}()`,
    caret: name.length + 1,
  }));
  const booleanItems = ["true", "false"].map((value): CompletionItem => ({ kind: "boolean", label: value, insert: value, caret: value.length }));
  return [...variableItems, ...functionItems, ...booleanItems];
}

function bracketItem(sigil: "$" | "@"): CompletionItem {
  return { kind: sigil === "$" ? "expression" : "declaration", label: `${sigil}{…}`, insert: `${sigil}{}`, caret: 2 };
}

function filterByPrefix(items: readonly CompletionItem[], prefix: string, hideExactMatch = false): CompletionItem[] {
  const needle = prefix.toLowerCase();
  const candidates = items.filter((item) => !(hideExactMatch && item.label.toLowerCase() === needle && needle !== ""));
  const starting = candidates.filter((item) => matchText(item).startsWith(needle));
  const containing = candidates.filter((item) => !matchText(item).startsWith(needle) && matchText(item).includes(needle));
  return [...starting, ...containing];
}

function matchText(item: CompletionItem) {
  return item.label.toLowerCase().replace(/^"/, "");
}

function result(from: number, to: number, items: CompletionItem[]): Completion | undefined {
  return items.length === 0 ? undefined : { from, to, items };
}

function optionKeysBefore(content: string, variables: readonly CompletionVariable[]) {
  const name = COMPARISON_BEFORE.exec(content)?.[1];
  const keys = variables.find((variable) => variable.name === name)?.options;
  return keys === undefined || keys.length === 0 ? undefined : keys;
}

function openStringStart(content: string): number | undefined {
  let start: number | undefined;
  for (let index = 0; index < content.length; index++) {
    const char = content.charAt(index);
    if (start !== undefined && char === "\\") {
      index++;
    } else if (char === '"') {
      start = start === undefined ? index : undefined;
    }
  }
  return start;
}

function hasAssignment(content: string) {
  return /^[^"]*=/.test(content);
}
