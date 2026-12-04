import { builtins } from "@/script/builtins";
import { CONTROL_SPECS, controlKindOf, controlOptions, declarationChoiceKeys, type InlineControlKind } from "@/script/controls";
import { DISPLAYS } from "@/script/displays";
import { isValidIdentifier } from "@/script/identifiers";
import { parseTemplate, tagAt } from "@/script/template";
import { isMapValue, type Value } from "@/script/values";

export type CompletionMode = "template" | "expression";

export type CompletionKind =
  | "expression"
  | "declaration"
  | "checkbox"
  | "number"
  | "choice"
  | "optionList"
  | "numberOption"
  | "checkboxOption"
  | "choiceOption"
  | "display"
  | "variable"
  | "function"
  | "boolean"
  | "option"
  | "key";

export interface CompletionVariable {
  name: string;
  detail: string;
  options: readonly string[];
  value?: Value;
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
  reopen?: boolean;
}

export interface Completion {
  from: number;
  to: number;
  items: CompletionItem[];
}

interface ValueKeys {
  kind: CompletionKind;
  keys: readonly string[];
  before: RegExp;
  outsideString: boolean;
}

const IDENTIFIER_BEFORE = /[A-Za-z_][A-Za-z0-9_]*$/;
const IDENTIFIER_AFTER = /^[A-Za-z0-9_]*/;
const IDENTIFIER_CHAR = /^[A-Za-z0-9_]$/;
const COMPARISON_BEFORE = /([A-Za-z_][A-Za-z0-9_]*)\s*[!=]=\s*$/;
const DECLARED_VALUE_BEFORE = /^\s*[A-Za-z_][A-Za-z0-9_]*\s*=\s*$/;
const OPTION_VALUE_BEFORE = /^\s*$/;
const ACCESS_PATH_BEFORE = /([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)\.([A-Za-z_][A-Za-z0-9_]*)?$/;
const FIXED_VALUE_AT_END = /=\s*(-?\d+(?:\.\d+)?|true|false|"(?:[^"\\]|\\.)*")\s*$/;
const FIXED_NUMBER_AT_END = /=\s*-?\d+(?:\.\d+)?\s*$/;
const FIXED_BOOLEAN_AT_END = /=\s*(true|false)\s*$/;
const FIXED_STRING_AT_END = /=\s*"(?:[^"\\]|\\.)*"\s*$/;
const OPTION_NAME_AT_END = /^\s*([A-Za-z_][A-Za-z0-9_]*)?$/;
const OPTION_NAME_BEFORE_COLON = /^\s*"?([^":\s]*)"?\s*$/;
const OPTION_NAME_AT_START = /^\s*"?([^":\s]*)/;
const DISPLAY_ENTRY = /^\s*"?display"?\s*:\s*"([^"]*)"\s*$/;
const OPTION_LIST_TRIGGERS = new Set([";", ",", " "]);
const DISPLAY_TRIGGERS = new Set([" ", ":"]);

const OPTION_INSERTS: Record<string, { insert: string; caret?: number; reopen?: boolean }> = {
  buttons: { insert: "buttons" },
  checkmark: { insert: "checkmark: false" },
  display: { insert: "display: ", reopen: true },
  options: { insert: "options: {}", caret: "options: {".length },
};

const OPTION_ITEM_KINDS: Record<InlineControlKind, CompletionKind> = {
  checkbox: "checkboxOption",
  number: "numberOption",
  choice: "choiceOption",
};

const CONTROL_TEMPLATES: readonly CompletionItem[] = [
  { kind: "checkbox", label: "@{… = true}", insert: "@{ = true}", caret: 2 },
  { kind: "number", label: "@{… = 0; min: 0, max: 10}", insert: "@{ = 0; min: 0, max: 10}", caret: 2 },
  { kind: "choice", label: '@{… = "a"; options: {a, b}}', insert: '@{ = "a"; options: {a, b}}', caret: 2 },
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
    return { from: caret, to: caret, items: [{ kind: "optionList", label: "; …", insert: "; ", caret: 2, reopen: true }] };
  }
  const keys = ownChoiceKeys(source, caret, variables);
  return completeExpression(
    request,
    contentStart,
    variables,
    keys === undefined ? undefined : { kind: "option", keys, before: DECLARED_VALUE_BEFORE, outsideString: false },
  );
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
  const kind = fixedControlKind(content.slice(0, semicolon));

  if (colon !== undefined) {
    const optionName = OPTION_NAME_BEFORE_COLON.exec(current.text.slice(0, colon))?.[1];
    const display = kind === undefined || optionName !== "display" ? undefined : CONTROL_SPECS[kind].display;
    const displays =
      display === undefined ? undefined : { kind: "display" as const, keys: DISPLAYS[display], before: OPTION_VALUE_BEFORE, outsideString: true };
    return completeExpression(request, contentStart + listStart + current.start + colon + 1, variables, displays);
  }
  const nameMatch = OPTION_NAME_AT_END.exec(current.text);
  if (kind === undefined || nameMatch === null) {
    return undefined;
  }
  const prefix = nameMatch[1] ?? "";
  if (!explicit && (typed == null || !(IDENTIFIER_CHAR.test(typed) || (prefix === "" && OPTION_LIST_TRIGGERS.has(typed))))) {
    return undefined;
  }
  const previous = entries.slice(0, -1);
  const used = new Set(previous.map((entry) => OPTION_NAME_AT_START.exec(entry.text)?.[1]));
  const display = previous.map((entry) => DISPLAY_ENTRY.exec(entry.text)?.[1]).find((value) => value !== undefined);
  const items = controlOptions(kind, display)
    .filter((name) => !used.has(name))
    .map((name): CompletionItem => {
      const { insert, caret: insertCaret, reopen } = OPTION_INSERTS[name] ?? { insert: `${name}: ` };
      return { kind: OPTION_ITEM_KINDS[kind], label: name, insert, caret: insertCaret ?? insert.length, ...(reopen ? { reopen } : {}) };
    });
  const to = caret + (IDENTIFIER_AFTER.exec(source.slice(caret))?.[0].length ?? 0);
  return result(caret - prefix.length, to, filterByPrefix(items, prefix, !explicit));
}

function fixedControlKind(declarationStart: string): InlineControlKind | undefined {
  if (FIXED_NUMBER_AT_END.test(declarationStart)) {
    return controlKindOf(0);
  }
  if (FIXED_BOOLEAN_AT_END.test(declarationStart)) {
    return controlKindOf(true);
  }
  return FIXED_STRING_AT_END.test(declarationStart) ? controlKindOf("") : undefined;
}

function ownChoiceKeys(source: string, caret: number, variables: readonly CompletionVariable[]): readonly string[] | undefined {
  const part = parseTemplate(source, { allowDeclarations: true }).parts.find(
    (candidate) => candidate.kind === "declaration" && candidate.span.start < caret && caret < candidate.span.end,
  );
  if (part?.kind !== "declaration") {
    return undefined;
  }
  const { declaration } = part;
  return declarationChoiceKeys(declaration) ?? variables.find((variable) => variable.name === declaration.name)?.options;
}

function completeExpression(
  request: CompletionRequest,
  contentStart: number,
  variables: readonly CompletionVariable[],
  valueKeys?: ValueKeys,
): Completion | undefined {
  const { source, caret, explicit, typed } = request;
  const content = source.slice(contentStart, caret);
  const stringStart = openStringStart(content);

  if (stringStart !== undefined) {
    const beforeString = content.slice(0, stringStart);
    const comparisonKeys = optionKeysBefore(beforeString, variables);
    const keys = comparisonKeys ?? (valueKeys?.before.test(beforeString) ? valueKeys.keys : undefined);
    if (keys === undefined) {
      return undefined;
    }
    const kind = comparisonKeys === undefined && valueKeys !== undefined ? valueKeys.kind : "option";
    const prefix = content.slice(stringStart + 1);
    const closingQuote = source.indexOf('"', caret);
    const lineEnd = source.indexOf("\n", caret);
    const hasClosingQuote = closingQuote !== -1 && (lineEnd === -1 || closingQuote < lineEnd);
    const items = keys.map((key): CompletionItem => {
      const insert = hasClosingQuote ? key : `${key}"`;
      return { kind, label: key, insert, caret: key.length + 1 };
    });
    const from = contentStart + stringStart + 1;
    return result(from, hasClosingQuote ? closingQuote : caret, filterByPrefix(items, prefix, !explicit));
  }

  const accessPath = ACCESS_PATH_BEFORE.exec(content);
  if (accessPath !== null) {
    return completeAccess(request, accessPath, variables);
  }
  if (isMapKeyPosition(content)) {
    return undefined;
  }

  const prefix = IDENTIFIER_BEFORE.exec(content)?.[0] ?? "";
  const from = caret - prefix.length;
  const to = caret + (IDENTIFIER_AFTER.exec(source.slice(caret))?.[0].length ?? 0);
  const beforePrefix = content.slice(0, content.length - prefix.length);

  if (valueKeys?.outsideString && valueKeys.before.test(beforePrefix)) {
    if (!explicit && (typed == null || !(IDENTIFIER_CHAR.test(typed) || (prefix === "" && DISPLAY_TRIGGERS.has(typed))))) {
      return undefined;
    }
    return result(from, to, filterByPrefix(quotedKeyItems(valueKeys.kind, valueKeys.keys), prefix, !explicit));
  }

  if (prefix === "") {
    const keys = optionKeysBefore(content, variables);
    if (keys !== undefined && (explicit || typed === " " || typed === "=")) {
      return result(from, to, quotedKeyItems("option", keys));
    }
    if (!explicit) {
      return undefined;
    }
  } else if (!explicit && (typed == null || !IDENTIFIER_CHAR.test(typed))) {
    return undefined;
  }

  return result(from, to, filterByPrefix(nameItems(variables), prefix, !explicit));
}

function completeAccess(request: CompletionRequest, match: RegExpExecArray, variables: readonly CompletionVariable[]): Completion | undefined {
  const { source, caret, explicit, typed } = request;
  const [, path = "", prefix = ""] = match;
  if (!explicit && (typed == null || !(typed === "." || IDENTIFIER_CHAR.test(typed)))) {
    return undefined;
  }
  const [name, ...keys] = path.split(".");
  const value = keys.reduce<Value | undefined>(
    (current, key) => (current !== undefined && isMapValue(current) ? current.get(key) : undefined),
    variables.find((variable) => variable.name === name)?.value,
  );
  if (value === undefined || !isMapValue(value)) {
    return undefined;
  }
  const items = [...value.keys()]
    .filter((key) => isValidIdentifier(key))
    .map((key): CompletionItem => ({ kind: "key", label: key, insert: key, caret: key.length }));
  const to = caret + (IDENTIFIER_AFTER.exec(source.slice(caret))?.[0].length ?? 0);
  return result(caret - prefix.length, to, filterByPrefix(items, prefix, !explicit));
}

function quotedKeyItems(kind: CompletionKind, keys: readonly string[]): CompletionItem[] {
  return keys.map((key): CompletionItem => ({ kind, label: `"${key}"`, insert: `"${key}"`, caret: key.length + 2 }));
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
  return {
    kind: sigil === "$" ? "expression" : "declaration",
    label: `${sigil}{…}`,
    insert: `${sigil}{}`,
    caret: 2,
    ...(sigil === "$" ? { reopen: true } : {}),
  };
}

function filterByPrefix(items: readonly CompletionItem[], prefix: string, hideExactMatch = false): CompletionItem[] {
  const needle = prefix.toLowerCase();
  const candidates = items.filter((item) => !(hideExactMatch && matchText(item) === needle && needle !== ""));
  const starting = candidates.filter((item) => matchText(item).startsWith(needle));
  const containing = candidates.filter((item) => !matchText(item).startsWith(needle) && matchText(item).includes(needle));
  return [...starting, ...containing];
}

function matchText(item: CompletionItem) {
  return item.label.toLowerCase().replace(/^"(.*)"$|^"/, "$1");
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

const OPENING_BRACKETS: Record<string, string> = { "(": ")", "{": "}", "[": "]" };
const CLOSING_BRACKETS = new Set(Object.values(OPENING_BRACKETS));

function scanTopLevel(content: string, visit: (char: string, index: number, depth: number) => boolean | void) {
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
      continue;
    }
    if (current === '"') {
      inString = true;
    } else if (current in OPENING_BRACKETS) {
      depth++;
    } else if (CLOSING_BRACKETS.has(current)) {
      depth--;
    }
    if (visit(current, index, depth) === true) {
      return;
    }
  }
}

function topLevelIndexOf(content: string, char: string): number | undefined {
  let found: number | undefined;
  scanTopLevel(content, (current, index, depth) => {
    if (current === char && depth === 0) {
      found = index;
      return true;
    }
  });
  return found;
}

function isMapKeyPosition(content: string) {
  const open: { bracket: string; hasValue: boolean }[] = [];
  scanTopLevel(content, (current) => {
    const innermost = open.at(-1);
    if (current in OPENING_BRACKETS) {
      open.push({ bracket: current, hasValue: false });
    } else if (CLOSING_BRACKETS.has(current)) {
      open.pop();
    } else if (innermost !== undefined && (current === ":" || current === ",")) {
      innermost.hasValue = current === ":";
    }
  });
  const innermost = open.at(-1);
  return innermost?.bracket === "{" && !innermost.hasValue;
}

function splitTopLevel(content: string): { text: string; start: number }[] {
  const entries: { text: string; start: number }[] = [];
  let start = 0;
  scanTopLevel(content, (current, index, depth) => {
    if (current === "," && depth === 0) {
      entries.push({ text: content.slice(start, index), start });
      start = index + 1;
    }
  });
  entries.push({ text: content.slice(start), start });
  return entries;
}

function hasAssignment(content: string) {
  return /^[^"]*=/.test(content);
}
