import { builtins } from "@/script/builtins";
import { CHECKBOX_CONTROL_OPTIONS, declarationChoiceKeys, NUMBER_CONTROL_OPTIONS } from "@/script/controls";
import { parseTemplate, tagAt } from "@/script/template";

export type CompletionMode = "template" | "expression";

export type CompletionKind =
  | "expression"
  | "declaration"
  | "checkbox"
  | "number"
  | "select"
  | "optionList"
  | "numberOption"
  | "checkboxOption"
  | "variable"
  | "function"
  | "boolean"
  | "option";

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
const DECLARED_VALUE_BEFORE = /^\s*[A-Za-z_][A-Za-z0-9_]*\s*=\s*$/;
const FIXED_VALUE_AT_END = /=\s*(-?\d+(?:\.\d+)?|true|false|"(?:[^"\\]|\\.)*")\s*$/;
const FIXED_NUMBER_AT_END = /=\s*-?\d+(?:\.\d+)?\s*$/;
const FIXED_BOOLEAN_AT_END = /=\s*(true|false)\s*$/;
const OPTION_INSERTS: Record<string, string> = { buttons: "buttons", circle: "circle", checkmark: "checkmark: false" };
const OPTION_NAME_AT_END = /^\s*([A-Za-z_][A-Za-z0-9_]*)?$/;
const OPTION_LIST_TRIGGERS = new Set([";", ",", " "]);

const CONTROL_TEMPLATES: readonly CompletionItem[] = [
  { kind: "checkbox", label: "@{… = true}", insert: "@{ = true}", caret: 2 },
  { kind: "number", label: "@{… = 0; min: 0, max: 10}", insert: "@{ = 0; min: 0, max: 10}", caret: 2 },
  { kind: "select", label: '@{… = "a"; a, b}', insert: '@{ = "a"; a, b}', caret: 2 },
];

export function complete(request: CompletionRequest, variables: readonly CompletionVariable[]): Completion | undefined {
  const { source, caret, mode } = request;
  const tag = tagAt(source, caret);

  if (tag.kind === "tag") {
    return tag.sigil === "@" ? completeDeclaration(request, tag.contentStart, variables) : completeExpression(request, tag.contentStart, variables);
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
    return { from: caret - 1, to: caret, items: [bracketItem(sigil), ...(sigil === "@" ? CONTROL_TEMPLATES : [])] };
  }

  const prefix = IDENTIFIER_BEFORE.exec(source.slice(0, caret))?.[0] ?? "";
  const brackets = prefix === "" ? [bracketItem("$"), ...(allowDeclarations ? [bracketItem("@"), ...CONTROL_TEMPLATES] : [])] : [];
  const wrapped = variables.map((variable): CompletionItem => {
    const insert = `\${${variable.name}}`;
    return { kind: "variable", label: variable.name, detail: variable.detail, insert, caret: insert.length };
  });
  return result(caret - prefix.length, caret, [...brackets, ...filterByPrefix(wrapped, prefix)]);
}

function completeDeclaration(request: CompletionRequest, contentStart: number, variables: readonly CompletionVariable[]): Completion | undefined {
  const { source, caret, explicit } = request;
  const content = source.slice(contentStart, caret);
  const semicolon = topLevelIndexOf(content, ";");

  if (semicolon !== undefined) {
    return completeOptions(request, contentStart, semicolon, variables);
  }
  if (!hasAssignment(content)) {
    return undefined;
  }
  if (explicit && FIXED_VALUE_AT_END.test(content)) {
    return { from: caret, to: caret, items: [{ kind: "optionList", label: "; …", insert: "; ", caret: 2 }] };
  }
  return completeExpression(request, contentStart, variables, ownChoiceKeys(source, caret));
}

function completeOptions(
  request: CompletionRequest,
  contentStart: number,
  semicolon: number,
  variables: readonly CompletionVariable[],
): Completion | undefined {
  const { source, caret, explicit, typed } = request;
  const content = source.slice(contentStart, caret);
  const listStart = semicolon + 1;
  const entries = splitTopLevel(content.slice(listStart));
  const current = entries.at(-1) ?? { text: "", start: 0 };
  const colon = topLevelIndexOf(current.text, ":");

  if (colon !== undefined) {
    return completeExpression(request, contentStart + listStart + current.start + colon + 1, variables);
  }
  const nameMatch = OPTION_NAME_AT_END.exec(current.text);
  const value = content.slice(0, semicolon);
  const control = FIXED_NUMBER_AT_END.test(value)
    ? { kind: "numberOption" as const, names: NUMBER_CONTROL_OPTIONS }
    : FIXED_BOOLEAN_AT_END.test(value)
      ? { kind: "checkboxOption" as const, names: CHECKBOX_CONTROL_OPTIONS }
      : undefined;
  if (control === undefined || nameMatch === null) {
    return undefined;
  }
  const prefix = nameMatch[1] ?? "";
  if (!explicit && (typed == null || !(IDENTIFIER_CHAR.test(typed) || (prefix === "" && OPTION_LIST_TRIGGERS.has(typed))))) {
    return undefined;
  }
  const used = new Set(entries.slice(0, -1).map((entry) => /^\s*"?([^":\s]*)/.exec(entry.text)?.[1]));
  const items = control.names
    .filter((name) => !used.has(name))
    .map((name): CompletionItem => {
      const insert = OPTION_INSERTS[name] ?? `${name}: `;
      return { kind: control.kind, label: name, insert, caret: insert.length };
    });
  const to = caret + (IDENTIFIER_AFTER.exec(source.slice(caret))?.[0].length ?? 0);
  return result(caret - prefix.length, to, filterByPrefix(items, prefix, !explicit));
}

function ownChoiceKeys(source: string, caret: number): string[] | undefined {
  const part = parseTemplate(source, { allowDeclarations: true }).parts.find(
    (candidate) => candidate.kind === "declaration" && candidate.span.start < caret && caret < candidate.span.end,
  );
  return part?.kind === "declaration" ? declarationChoiceKeys(part.declaration) : undefined;
}

function completeExpression(
  request: CompletionRequest,
  contentStart: number,
  variables: readonly CompletionVariable[],
  valueKeys?: readonly string[],
): Completion | undefined {
  const { source, caret, explicit, typed } = request;
  const content = source.slice(contentStart, caret);
  const stringStart = openStringStart(content);

  if (stringStart !== undefined) {
    const beforeString = content.slice(0, stringStart);
    const keys = optionKeysBefore(beforeString, variables) ?? (DECLARED_VALUE_BEFORE.test(beforeString) ? valueKeys : undefined);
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

function topLevelIndexOf(content: string, char: string): number | undefined {
  let inString = false;
  let depth = 0;
  for (let index = 0; index < content.length; index++) {
    const current = content.charAt(index);
    if (inString) {
      if (current === "\\") {
        index++;
      } else if (current === '"') {
        inString = false;
      }
    } else if (current === '"') {
      inString = true;
    } else if (current === "(") {
      depth++;
    } else if (current === ")") {
      depth--;
    } else if (current === char && depth === 0) {
      return index;
    }
  }
  return undefined;
}

function splitTopLevel(content: string): { text: string; start: number }[] {
  const entries: { text: string; start: number }[] = [];
  let start = 0;
  for (let comma = topLevelIndexOf(content, ","); comma !== undefined; comma = topLevelIndexOf(content.slice(start), ",")) {
    entries.push({ text: content.slice(start, start + comma), start });
    start += comma + 1;
  }
  entries.push({ text: content.slice(start), start });
  return entries;
}

function hasAssignment(content: string) {
  return /^[^"]*=/.test(content);
}
