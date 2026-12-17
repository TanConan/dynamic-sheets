import { builtins, RANDOM_FUNCTION } from "@/script/builtins";
import { commentStart } from "@/script/function-body";
import { controlKindOf, declarationChoiceKeys } from "@/script/controls";
import { IMAGE_KEYWORD_OPTIONS, isImageKeywordOption } from "@/script/image-size";
import { isSwitchOption, optionNames, SUBJECT_DISPLAYS, type OptionSubject } from "@/script/options";
import { isValidIdentifier } from "@/script/identifiers";
import { isStylePropertyName, STYLE_PROPERTIES, stylePropertyNames, type StylePlace } from "@/script/style";
import { parseTemplate, tagAt } from "@/script/template";
import {
  isMapValue,
  isReferenceTab,
  referenceLiteral,
  RESOURCE_REFERENCE_TABS,
  STYLE_TAB,
  TABLE_TAB,
  typeOf,
  type ReferenceTab,
  type Value,
  type ValueType,
} from "@/script/values";

export type CompletionMode = "template" | "expression" | "body";

export type CompletionKind =
  | "expression"
  | "declaration"
  | "checkbox"
  | "namedCheckbox"
  | "number"
  | "namedNumber"
  | "choice"
  | "namedChoice"
  | "optionList"
  | "numberOption"
  | "checkboxOption"
  | "choiceOption"
  | "valueOption"
  | "styleProperty"
  | "styleValue"
  | "resourceTab"
  | ReferenceTab
  | "table"
  | "style"
  | "tableColumn"
  | "display"
  | "fit"
  | "verticalAlign"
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
  assignable?: boolean;
}

export interface CompletionFunction {
  name: string;
  detail: string;
}

export interface BodyCompletionContext {
  parameters: readonly string[];
  functions: readonly CompletionFunction[];
}

export type CompletionPreview = { kind: "color"; color: string } | { kind: "icon"; image: string } | { kind: "image"; url: string };

export interface CompletionResource {
  key: string;
  preview?: CompletionPreview;
}

export interface CompletionTable {
  key: string;
  columns: readonly { key: string; label: string }[];
}

export type CompletionResources = Readonly<Record<ReferenceTab, readonly CompletionResource[]>> & {
  readonly tables?: readonly CompletionTable[];
  readonly styles?: readonly CompletionResource[];
};

const NO_RESOURCES: CompletionResources = { color: [], icon: [], image: [] };

export interface CompletionRequest {
  source: string;
  caret: number;
  mode: CompletionMode;
  allowDeclarations: boolean;
  explicit: boolean;
  typed?: string | null;
  stylePlace?: StylePlace;
  body?: BodyCompletionContext;
}

export interface CompletionItem {
  kind: CompletionKind;
  label: string;
  detail?: string;
  insert: string;
  caret: number;
  reopen?: boolean;
  preview?: CompletionPreview;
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
  items?: readonly CompletionItem[];
}

interface ValueContext {
  keys?: ValueKeys;
  stylePlace?: StylePlace;
}

interface EntryList {
  start: number;
  kind: CompletionKind;
  names: (previous: readonly string[]) => readonly string[];
  valueContext: (name: string | undefined) => ValueContext;
  entryItems?: readonly CompletionItem[];
}

interface Context {
  variables: () => readonly CompletionVariable[];
  resources: CompletionResources;
  names?: readonly CompletionItem[];
}

const IDENTIFIER_BEFORE = /[A-Za-z_][A-Za-z0-9_]*$/;
const IDENTIFIER_AFTER = /^[A-Za-z0-9_]*/;
const IDENTIFIER_CHAR = /^[A-Za-z0-9_]$/;
const COMPARISON_BEFORE = /([A-Za-z_][A-Za-z0-9_]*)\s*[!=]=\s*$/;
const DECLARED_VALUE_BEFORE = /^\s*[A-Za-z_][A-Za-z0-9_]*\s*=\s*$/;
const OPTION_VALUE_BEFORE = /^\s*$/;
const IMAGE_REFERENCE = /^#image\.[A-Za-z0-9_]+$/;
const ACCESS_PATH_BEFORE = /([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)\.([A-Za-z_][A-Za-z0-9_]*)?$/;
const FIXED_VALUE_AT_END = /(?:^|=)\s*(-?\d+(?:\.\d+)?|true|false|"(?:[^"\\]|\\.)*")\s*$/;
const FIXED_NUMBER_AT_END = /(?:^|=)\s*-?\d+(?:\.\d+)?\s*$/;
const FIXED_BOOLEAN_AT_END = /(?:^|=)\s*(true|false)\s*$/;
const FIXED_STRING_AT_END = /(?:^|=)\s*"(?:[^"\\]|\\.)*"\s*$/;
const OPTION_NAME_AT_END = /^\s*([A-Za-z_][A-Za-z0-9_]*)?$/;
const OPTION_NAME_BEFORE_COLON = /^\s*"?([^":\s]*)"?\s*$/;
const OPTION_NAME_AT_START = /^\s*"?([^":\s]*)/;
const DISPLAY_ENTRY = /^\s*"?display"?\s*:\s*"([^"]*)"\s*$/;
const REFERENCE_TAB_BEFORE = /#([A-Za-z_][A-Za-z0-9_]*)?$/;
const REFERENCE_KEY_BEFORE = /#([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)?$/;
const TABLE_COLUMN_BEFORE = /#table\.([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)?$/;
const TABLE_KEY_COLUMN_BEFORE = /#table\.([A-Za-z_][A-Za-z0-9_]*)(?:\.[A-Za-z_][A-Za-z0-9_]*)?\[\s*([A-Za-z_][A-Za-z0-9_]*)?$/;
const SHEET_VARIABLE_BEFORE = /@([A-Za-z_][A-Za-z0-9_]*)?$/;
const LOCAL_DECLARATION = /^\s*let\s+([A-Za-z_][A-Za-z0-9_]*)/gm;
const ENTRY_TRIGGERS = new Set([";", ",", " ", "{"]);
const DISPLAY_TRIGGERS = new Set([" ", ":"]);

const ENTRY_INSERTS: Record<string, { insert: string; caret?: number; reopen?: boolean }> = {
  display: { insert: "display: ", reopen: true },
  options: { insert: "options: {}", caret: "options: {".length },
  style: { insert: "style: {}", caret: "style: {".length, reopen: true },
  color: { insert: "color: ", reopen: true },
  background: { insert: "background: ", reopen: true },
  fontWeight: { insert: "fontWeight: ", reopen: true },
  fontStyle: { insert: "fontStyle: ", reopen: true },
  textAlign: { insert: "textAlign: ", reopen: true },
  borderStyle: { insert: "borderStyle: ", reopen: true },
  borderColor: { insert: "borderColor: ", reopen: true },
  boxBackground: { insert: "boxBackground: ", reopen: true },
};

const OPTION_ITEM_KINDS: Record<OptionSubject, CompletionKind> = {
  checkbox: "checkboxOption",
  number: "numberOption",
  choice: "choiceOption",
  value: "valueOption",
};

const CONTROL_TEMPLATES: readonly CompletionItem[] = [
  { kind: "checkbox", label: "@{true;}", insert: "@{true;}", caret: "@{true".length },
  { kind: "namedCheckbox", label: "@{… = true;}", insert: "@{ = true;}", caret: 2 },
  { kind: "number", label: "@{0; min: 0, max: 10}", insert: "@{0; min: 0, max: 10}", caret: "@{0".length },
  { kind: "namedNumber", label: "@{… = 0; min: 0, max: 10}", insert: "@{ = 0; min: 0, max: 10}", caret: 2 },
  { kind: "choice", label: '@{"a"; options: {a, b}}', insert: '@{"a"; options: {a, b}}', caret: '@{"a'.length },
  { kind: "namedChoice", label: '@{… = "a"; options: {a, b}}', insert: '@{ = "a"; options: {a, b}}', caret: 2 },
];

const ICON_ITEM: CompletionItem = { kind: "icon", label: "${#icon.…}", insert: "${#icon.}", caret: "${#icon.".length, reopen: true };

export function complete(
  request: CompletionRequest,
  variables: () => readonly CompletionVariable[],
  resources: CompletionResources = NO_RESOURCES,
): Completion | undefined {
  const { source, caret, mode } = request;
  const context: Context = { variables, resources };
  if (mode === "body") {
    return completeBody(request, context);
  }
  const tag = tagAt(source, caret);
  const fieldStyle = mode === "expression" ? request.stylePlace : undefined;

  if (tag.kind === "tag") {
    return tag.sigil === "@" ? completeDeclaration(request, tag.contentStart, context) : completeInterpolation(request, tag.contentStart, context, fieldStyle);
  }
  return mode === "expression" ? completeExpression(request, 0, context, { stylePlace: fieldStyle }) : completeText(request, variables);
}

function completeBody(request: CompletionRequest, context: Context): Completion | undefined {
  const { source, caret, explicit, typed } = request;
  const lineStart = source.lastIndexOf("\n", caret - 1) + 1;
  const line = source.slice(lineStart, caret);
  if (commentStart(line) !== undefined) {
    return undefined;
  }
  const sheetMatch = openStringStart(line) === undefined ? SHEET_VARIABLE_BEFORE.exec(line) : null;
  if (sheetMatch !== null) {
    const prefix = sheetMatch[1] ?? "";
    if (!explicit && (typed == null || !(typed === "@" || IDENTIFIER_CHAR.test(typed)))) {
      return undefined;
    }
    const to = caret + (IDENTIFIER_AFTER.exec(source.slice(caret))?.[0].length ?? 0);
    const items = context
      .variables()
      .toSorted((a, b) => Number(b.assignable === true) - Number(a.assignable === true))
      .map((variable): CompletionItem => ({
        kind: "variable",
        label: variable.name,
        detail: variable.detail,
        insert: variable.name,
        caret: variable.name.length,
      }));
    return result(caret - prefix.length, to, filterByPrefix(items, prefix, !explicit));
  }
  return completeExpression(request, lineStart, { ...context, names: bodyNameItems(source.slice(0, lineStart), request.body) });
}

function bodyNameItems(before: string, body: BodyCompletionContext | undefined): CompletionItem[] {
  const locals = [...new Set([...(body?.parameters ?? []), ...[...before.matchAll(LOCAL_DECLARATION)].map((match) => match[1] ?? "")])].filter(Boolean);
  const localItems = locals.map((name): CompletionItem => ({ kind: "variable", label: name, insert: name, caret: name.length }));
  const functionItems = (body?.functions ?? []).map((sheetFunction): CompletionItem => ({
    kind: "function",
    label: sheetFunction.name,
    detail: sheetFunction.detail,
    insert: `${sheetFunction.name}()`,
    caret: sheetFunction.name.length + 1,
  }));
  const randomItem: CompletionItem = {
    kind: "function",
    label: RANDOM_FUNCTION,
    detail: `${RANDOM_FUNCTION}(min, max)`,
    insert: `${RANDOM_FUNCTION}()`,
    caret: RANDOM_FUNCTION.length + 1,
  };
  return [...localItems, ...functionItems, ...builtinItems(), randomItem, ...booleanItems()];
}

function completeText(request: CompletionRequest, variables: () => readonly CompletionVariable[]): Completion | undefined {
  const { source, caret, typed, explicit, allowDeclarations } = request;

  if (!explicit) {
    const sigil = typed === "$" || (typed === "@" && allowDeclarations) ? typed : undefined;
    if (sigil === undefined || source.charAt(caret - 1) !== sigil || source.charAt(caret - 2) === "\\") {
      return undefined;
    }
    return { from: caret - 1, to: caret, items: [bracketItem(sigil), ...(sigil === "@" ? CONTROL_TEMPLATES : [])] };
  }

  const prefix = IDENTIFIER_BEFORE.exec(source.slice(0, caret))?.[0] ?? "";
  const brackets = prefix === "" ? [bracketItem("$"), ICON_ITEM, ...(allowDeclarations ? [bracketItem("@"), ...CONTROL_TEMPLATES] : [])] : [];
  const wrapped = variables().map((variable): CompletionItem => {
    const insert = `\${${variable.name}}`;
    return { kind: "variable", label: variable.name, detail: variable.detail, insert, caret: insert.length };
  });
  return result(caret - prefix.length, caret, [...brackets, ...filterByPrefix(wrapped, prefix)]);
}

function completeInterpolation(request: CompletionRequest, contentStart: number, context: Context, stylePlace?: StylePlace): Completion | undefined {
  const semicolon = topLevelIndexOf(request.source.slice(contentStart, request.caret), ";");
  return semicolon === undefined
    ? completeExpression(request, contentStart, context, { stylePlace })
    : completeEntries(
        request,
        context,
        optionList(contentStart + semicolon + 1, "value", context, expressionType(request.source.slice(contentStart, contentStart + semicolon), context)),
      );
}

function completeDeclaration(request: CompletionRequest, contentStart: number, context: Context): Completion | undefined {
  const { source, caret, explicit } = request;
  const content = source.slice(contentStart, caret);
  const semicolon = topLevelIndexOf(content, ";");

  if (semicolon !== undefined) {
    const declarationStart = content.slice(0, semicolon);
    const subject = fixedControlKind(declarationStart) ?? "value";
    const valueType = expressionType(declarationStart.slice(declarationStart.indexOf("=") + 1), context);
    return completeEntries(request, context, optionList(contentStart + semicolon + 1, subject, context, valueType));
  }
  if (explicit && FIXED_VALUE_AT_END.test(content)) {
    return { from: caret, to: caret, items: [{ kind: "optionList", label: "; …", insert: "; ", caret: 2, reopen: true }] };
  }
  if (!hasAssignment(content)) {
    return undefined;
  }
  const keys = ownChoiceKeys(source, caret, context.variables());
  return completeExpression(request, contentStart, context, {
    keys: keys === undefined ? undefined : { kind: "option", keys, before: DECLARED_VALUE_BEFORE, outsideString: false },
  });
}

function expressionType(expression: string, context: Context): ValueType | undefined {
  const trimmed = expression.trim();
  if (IMAGE_REFERENCE.test(trimmed)) {
    return "image";
  }
  const value = context.variables().find((variable) => variable.name === trimmed)?.value;
  return value === undefined ? undefined : typeOf(value);
}

function optionList(start: number, subject: OptionSubject, context: Context, valueType?: ValueType): EntryList {
  const optionMaps = context.variables().filter((variable) => variable.value !== undefined && isMapValue(variable.value));
  return {
    start,
    kind: OPTION_ITEM_KINDS[subject],
    entryItems: optionMaps.map((variable): CompletionItem => ({
      kind: "variable",
      label: variable.name,
      detail: variable.detail,
      insert: variable.name,
      caret: variable.name.length,
    })),
    names: (previous) => {
      const display = previous.map((entry) => DISPLAY_ENTRY.exec(entry)?.[1]).find((value) => value !== undefined);
      return optionNames(subject, display, valueType);
    },
    valueContext: (name) => {
      if (name === "display") {
        return { keys: { kind: "display", keys: SUBJECT_DISPLAYS[subject], before: OPTION_VALUE_BEFORE, outsideString: true } };
      }
      if (name !== undefined && isImageKeywordOption(name)) {
        return { keys: { kind: name, keys: IMAGE_KEYWORD_OPTIONS[name], before: OPTION_VALUE_BEFORE, outsideString: true } };
      }
      return name === "style" ? { stylePlace: "value" } : {};
    },
  };
}

function styleList(start: number, place: StylePlace, context: Context): EntryList {
  return {
    start,
    kind: "styleProperty",
    names: () => stylePropertyNames(place),
    valueContext: (name) => {
      if (name !== undefined && isStylePropertyName(name) && STYLE_PROPERTIES[name].type === "color") {
        return { keys: { kind: "color", keys: [], before: OPTION_VALUE_BEFORE, outsideString: true, items: referenceItems("color", context, true) } };
      }
      const values = name !== undefined && isStylePropertyName(name) ? STYLE_PROPERTIES[name].values : undefined;
      return values === undefined ? {} : { keys: { kind: "styleValue", keys: values, before: OPTION_VALUE_BEFORE, outsideString: true } };
    },
  };
}

function completeEntries(request: CompletionRequest, context: Context, list: EntryList): Completion | undefined {
  const { source, caret, explicit, typed } = request;
  const entries = splitTopLevel(source.slice(list.start, caret));
  const current = entries.at(-1) ?? { text: "", start: 0 };
  const colon = topLevelIndexOf(current.text, ":");

  if (colon !== undefined) {
    const name = OPTION_NAME_BEFORE_COLON.exec(current.text.slice(0, colon))?.[1];
    return completeExpression(request, list.start + current.start + colon + 1, context, list.valueContext(name));
  }
  const nameMatch = OPTION_NAME_AT_END.exec(current.text);
  if (nameMatch === null) {
    return undefined;
  }
  const prefix = nameMatch[1] ?? "";
  if (!explicit && (typed == null || !(IDENTIFIER_CHAR.test(typed) || (prefix === "" && ENTRY_TRIGGERS.has(typed))))) {
    return undefined;
  }
  const previous = entries.slice(0, -1).map((entry) => entry.text);
  const used = new Set(previous.map((entry) => OPTION_NAME_AT_START.exec(entry)?.[1]));
  const items = list
    .names(previous)
    .filter((name) => !used.has(name))
    .map((name): CompletionItem => {
      const { insert, caret: insertCaret, reopen } = ENTRY_INSERTS[name] ?? { insert: isSwitchOption(name) ? name : `${name}: ` };
      return { kind: list.kind, label: name, insert, caret: insertCaret ?? insert.length, ...(reopen ? { reopen } : {}) };
    })
    .concat(list.entryItems?.filter((item) => !used.has(item.label)) ?? []);
  const to = caret + (IDENTIFIER_AFTER.exec(source.slice(caret))?.[0].length ?? 0);
  return result(caret - prefix.length, to, filterByPrefix(items, prefix, !explicit));
}

function fixedControlKind(declarationStart: string): OptionSubject | undefined {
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

function completeExpression(request: CompletionRequest, contentStart: number, context: Context, valueContext: ValueContext = {}): Completion | undefined {
  const { source, caret, explicit, typed } = request;
  const { variables } = context;
  const { keys: valueKeys, stylePlace } = valueContext;
  const content = source.slice(contentStart, caret);
  const styleMap = stylePlace === undefined ? undefined : styleMapStart(content);
  if (stylePlace !== undefined && styleMap !== undefined) {
    return completeEntries(request, context, styleList(contentStart + styleMap + 1, stylePlace, context));
  }

  const stringStart = openStringStart(content);
  if (stringStart !== undefined) {
    const beforeString = content.slice(0, stringStart);
    const comparisonKeys = optionKeysBefore(beforeString, variables());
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

  const reference = completeReference(request, content, context);
  if (reference !== undefined) {
    return reference.completion;
  }

  const accessPath = ACCESS_PATH_BEFORE.exec(content);
  if (accessPath !== null) {
    return completeAccess(request, accessPath, variables());
  }
  if (isMapKeyPosition(content)) {
    return undefined;
  }

  const prefix = IDENTIFIER_BEFORE.exec(content)?.[0] ?? "";
  const from = caret - prefix.length;
  const to = caret + (IDENTIFIER_AFTER.exec(source.slice(caret))?.[0].length ?? 0);
  const beforePrefix = content.slice(0, content.length - prefix.length);

  if (valueKeys?.outsideString && valueKeys.before.test(beforePrefix) && !(valueKeys.items !== undefined && prefix !== "")) {
    if (!explicit && (typed == null || !(IDENTIFIER_CHAR.test(typed) || (prefix === "" && DISPLAY_TRIGGERS.has(typed))))) {
      return undefined;
    }
    return result(from, to, filterByPrefix(valueKeys.items ?? quotedKeyItems(valueKeys.kind, valueKeys.keys), prefix, !explicit));
  }

  if (prefix === "") {
    const keys = optionKeysBefore(content, variables());
    if (keys !== undefined && (explicit || typed === " " || typed === "=")) {
      return result(from, to, quotedKeyItems("option", keys));
    }
    if (!explicit) {
      return undefined;
    }
  } else if (!explicit && (typed == null || !IDENTIFIER_CHAR.test(typed))) {
    return undefined;
  }

  return result(from, to, filterByPrefix(namesOf(context), prefix, !explicit));
}

function completeReference(request: CompletionRequest, content: string, context: Context): { completion: Completion | undefined } | undefined {
  const { source, caret, explicit, typed } = request;
  const to = caret + (IDENTIFIER_AFTER.exec(source.slice(caret))?.[0].length ?? 0);
  const keyColumnMatch = TABLE_KEY_COLUMN_BEFORE.exec(content);
  if (keyColumnMatch !== null) {
    const [, table = "", prefix = ""] = keyColumnMatch;
    if (!explicit && (typed == null || !(typed === "[" || IDENTIFIER_CHAR.test(typed)))) {
      return { completion: undefined };
    }
    const columns = columnItems(table, context, (column) => `${column}: `);
    return { completion: result(caret - prefix.length, to, filterByPrefix([...columns, ...namesOf(context)], prefix, !explicit)) };
  }
  const columnMatch = TABLE_COLUMN_BEFORE.exec(content);
  if (columnMatch !== null) {
    const [, table = "", prefix = ""] = columnMatch;
    const triggered = explicit || (typed != null && (typed === "." || IDENTIFIER_CHAR.test(typed)));
    const items = triggered ? columnItems(table, context, (column) => `${column}[]`, true) : [];
    return { completion: result(caret - prefix.length, to, filterByPrefix(items, prefix, !explicit)) };
  }
  const keyMatch = REFERENCE_KEY_BEFORE.exec(content);
  if (keyMatch !== null) {
    const [, tab = "", prefix = ""] = keyMatch;
    const triggered = explicit || (typed != null && (typed === "." || IDENTIFIER_CHAR.test(typed)));
    const items = !triggered
      ? []
      : tab === TABLE_TAB
        ? tableItems(context)
        : tab === STYLE_TAB
          ? styleItems(context)
          : isReferenceTab(tab)
            ? referenceItems(tab, context, false)
            : [];
    return { completion: result(caret - prefix.length, to, filterByPrefix(items, prefix, !explicit)) };
  }
  const tabMatch = REFERENCE_TAB_BEFORE.exec(content);
  if (tabMatch === null) {
    return undefined;
  }
  const prefix = tabMatch[1] ?? "";
  const triggered = explicit || (typed != null && (typed === "#" || IDENTIFIER_CHAR.test(typed)));
  const items = RESOURCE_REFERENCE_TABS.map((tab): CompletionItem => ({
    kind: "resourceTab",
    label: tab,
    insert: `${tab}.`,
    caret: tab.length + 1,
    reopen: true,
  }));
  return { completion: triggered ? result(caret - prefix.length, to, filterByPrefix(items, prefix)) : undefined };
}

function referenceItems(tab: ReferenceTab, context: Context, withTab: boolean): CompletionItem[] {
  return context.resources[tab].map((resource): CompletionItem => {
    const insert = withTab ? referenceLiteral({ tab, key: resource.key }) : resource.key;
    return { kind: tab, label: insert, insert, caret: insert.length, ...(resource.preview === undefined ? {} : { preview: resource.preview }) };
  });
}

function styleItems(context: Context): CompletionItem[] {
  return (context.resources.styles ?? []).map((style): CompletionItem => ({ kind: "style", label: style.key, insert: style.key, caret: style.key.length }));
}

function tableItems(context: Context): CompletionItem[] {
  return (context.resources.tables ?? []).map((table): CompletionItem => {
    const insert = `${table.key}.`;
    return { kind: "table", label: table.key, insert, caret: insert.length, reopen: true };
  });
}

function columnItems(tableKey: string, context: Context, insertOf: (column: string) => string, reopenInside = false): CompletionItem[] {
  const table = context.resources.tables?.find((candidate) => candidate.key === tableKey);
  return (table?.columns ?? []).map((column): CompletionItem => {
    const insert = insertOf(column.key);
    const caret = reopenInside ? insert.length - 1 : insert.length;
    return {
      kind: "tableColumn",
      label: column.key,
      ...(column.label === "" ? {} : { detail: column.label }),
      insert,
      caret,
      ...(reopenInside ? { reopen: true } : {}),
    };
  });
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

function namesOf(context: Context): readonly CompletionItem[] {
  return context.names ?? nameItems(context.variables());
}

function nameItems(variables: readonly CompletionVariable[]): CompletionItem[] {
  const variableItems = variables.map((variable): CompletionItem => ({
    kind: "variable",
    label: variable.name,
    detail: variable.detail,
    insert: variable.name,
    caret: variable.name.length,
  }));
  return [...variableItems, ...builtinItems(), ...booleanItems()];
}

function builtinItems(): CompletionItem[] {
  return [...builtins].map(([name, builtin]): CompletionItem => ({
    kind: "function",
    label: name,
    detail: builtin.arity === "unary" ? `${name}(x)` : `${name}(a, b, …)`,
    insert: `${name}()`,
    caret: name.length + 1,
  }));
}

function booleanItems(): CompletionItem[] {
  return ["true", "false"].map((value): CompletionItem => ({ kind: "boolean", label: value, insert: value, caret: value.length }));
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

function openBrackets(content: string) {
  const open: { bracket: string; index: number; hasValue: boolean }[] = [];
  scanTopLevel(content, (current, index) => {
    const innermost = open.at(-1);
    if (current in OPENING_BRACKETS) {
      open.push({ bracket: current, index, hasValue: false });
    } else if (CLOSING_BRACKETS.has(current)) {
      open.pop();
    } else if (innermost !== undefined && (current === ":" || current === ",")) {
      innermost.hasValue = current === ":";
    }
  });
  return open;
}

function isMapKeyPosition(content: string) {
  const innermost = openBrackets(content).at(-1);
  return innermost?.bracket === "{" && !innermost.hasValue;
}

function styleMapStart(content: string): number | undefined {
  const open = openBrackets(content);
  const [outermost] = open;
  return open.length === 1 && outermost?.bracket === "{" && content.slice(0, outermost.index).trim() === "" ? outermost.index : undefined;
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
