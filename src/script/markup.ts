import { walkExpression, type Expression, type OptionEntry, type Span, type Template, type TemplatePart } from "@/script/ast";
import { declarationSubject } from "@/script/controls";
import { TAG_DISPLAY } from "@/script/displays";
import { literalValueOf } from "@/script/map-literal";
import { stringRawToTemplateText, templateTextToStringRaw } from "@/script/scan";
import { parseStyleSource, styleSourceText, withStyleEntry, type StyleSource } from "@/script/style-source";
import { parseTemplate, type TemplateOptions } from "@/script/template";
import { isReferenceValue, referenceValue, sourceLiteral } from "@/script/values";

export type MarkupColor = "color" | "background";

export type MarkupList = "bullet" | "number";

export type MarkupAction =
  | { kind: "style"; key: string }
  | { kind: "lineStyle"; key: string | undefined }
  | { kind: "lineToggle"; key: string }
  | { kind: "list"; list: MarkupList }
  | { kind: "indent"; step: 1 | -1 }
  | { kind: "color"; property: MarkupColor; key: string | undefined }
  | { kind: "tag"; key: string | undefined }
  | { kind: "insert"; text: string; block?: true }
  | { kind: "clear" };

export type MarkupBlock = "computedStyle" | "invalidTag";

export interface MarkupState {
  span: boolean;
  references: ReadonlySet<string>;
  color: string | undefined;
  background: string | undefined;
  tag: boolean;
  tagAllowed: boolean;
  lines: boolean;
  lineReferences: ReadonlySet<string>;
  blocked?: MarkupBlock;
}

export interface Selection {
  start: number;
  end: number;
}

export interface MarkupEdit {
  source: string;
  selection: Selection;
}

export interface Markup {
  state: MarkupState;
  apply(action: MarkupAction): MarkupEdit;
}

export interface MarkupOptions extends TemplateOptions {
  blocks: boolean;
  blockStyles: ReadonlySet<string>;
}

export const LIST_LEVELS = 3;

const LIST_PREFIXES: Readonly<Record<MarkupList, string>> = { bullet: "bullet", number: "number" };
const WRAPPER_HEAD = '${"';

type TagPart = Exclude<TemplatePart, { kind: "text" }>;

interface Level {
  template: Template;
  source: string;
  top: boolean;
  owner?: TagPart;
  parent?: Level;
}

type MarkupOption = { kind: "option"; name: string; text?: string } | { kind: "map"; text: string };

interface Tag {
  span: Span;
  head: string;
  headStart: number;
  sigil: "$" | "@";
  raw?: { text: string; start: number };
  options: MarkupOption[];
  canBeTag: boolean;
  hasOptionList?: true;
  invalid?: true;
  top: boolean;
}

type SpanTarget = { kind: "tag"; tag: Tag } | { kind: "wrap"; span: Span; top: boolean; invalid: boolean };

type LineTarget = { kind: "tag"; tag: Tag } | { kind: "text"; span: Span; top: boolean };

interface Edit {
  span: Span;
  text: string;
  mapInside(position: number): number;
}

export function markupAt(source: string, selection: Selection, options: MarkupOptions): Markup | undefined {
  const top: Level = { template: parseTemplate(source, options), source, top: true };
  const located = locate(top, selection);
  const spans = spanTargets(source, located, selection);
  const lines = options.blocks ? lineTargets(source, located, selection) : [];
  if (spans.length === 0 && !options.blocks) {
    return undefined;
  }
  const spanStyles = spans.map((target) => styleOf(target));
  const tags = spans.flatMap((target) => (target.kind === "tag" ? [target.tag] : []));
  const wrapsInvalid = spans.some((target) => target.kind === "wrap" && target.invalid);
  const blocked: MarkupBlock | undefined =
    wrapsInvalid || tags.some((tag) => tag.invalid) ? "invalidTag" : spanStyles.includes(undefined) ? "computedStyle" : undefined;
  const literalStyles = spanStyles.filter((style): style is StyleSource => style !== undefined);
  const state: MarkupState = {
    span: spans.length > 0,
    references: commonReferences(literalStyles),
    color: commonColor(literalStyles, "color"),
    background: commonColor(literalStyles, "background"),
    tag: spans.length > 0 && spans.every((target) => target.kind === "tag" && optionText(target.tag, "display") === sourceLiteral(TAG_DISPLAY)),
    tagAllowed: spans.every((target) => target.kind === "wrap" || target.tag.canBeTag),
    lines: options.blocks,
    lineReferences: commonReferences(lines.map((line) => (line.kind === "tag" ? styleOf(line) : undefined) ?? EMPTY_STYLE)),
    ...(blocked === undefined ? {} : { blocked }),
  };
  return {
    state,
    apply: (action) => applyEdits(source, selection, editsFor(source, located, selection, spans, lines, state, action, options)),
  };
}

const EMPTY_STYLE: StyleSource = { references: [], entries: new Map(), entriesSource: "" };

interface Located {
  level: Level;
  inTag?: TagPart;
}

function locate(level: Level, selection: Selection): Located {
  const part = level.template.parts.find(
    (candidate): candidate is TagPart => candidate.kind !== "text" && candidate.span.start < selection.start && selection.end < candidate.span.end,
  );
  if (part === undefined) {
    return { level };
  }
  const nested = stringTemplatesOf(level.source, part).find(
    (template) => template.offset <= selection.start && selection.end <= template.offset + template.source.length,
  );
  return nested === undefined ? { level, inTag: part } : locate({ template: nested, source: level.source, top: false, owner: part, parent: level }, selection);
}

function stringTemplatesOf(source: string, part: TagPart): Template[] {
  const expressions = part.kind === "expression" ? [part.expression] : part.kind === "declaration" ? [part.declaration.expression] : [];
  const templates: Template[] = [];
  for (const expression of expressions) {
    walkExpression(expression, (node) => {
      if (node.kind === "template") {
        templates.push(node.template);
      } else if (node.kind === "literal" && typeof node.value === "string") {
        templates.push(literalTemplate(source, node.span));
      }
    });
  }
  return templates;
}

function literalTemplate(source: string, span: Span): Template {
  const content = { start: span.start + 1, end: span.end - 1 };
  const raw = source.slice(content.start, content.end);
  return { source: raw, offset: content.start, parts: raw === "" ? [] : [{ kind: "text", text: raw, span: content }] };
}

function spanTargets(source: string, { level, inTag }: Located, selection: Selection): SpanTarget[] {
  if (inTag !== undefined) {
    return [{ kind: "tag", tag: tagOf(source, inTag, level.top) }];
  }
  const owner = ownerTag(source, level);
  if (selection.start === selection.end) {
    return owner === undefined ? [] : [{ kind: "tag", tag: owner }];
  }
  const span = expandedRange(level, selection);
  if (source.slice(span.start, span.end).trim() === "") {
    return [];
  }
  const exact = level.template.parts.find((part): part is TagPart => part.kind !== "text" && part.span.start === span.start && part.span.end === span.end);
  if (exact !== undefined) {
    return [{ kind: "tag", tag: tagOf(source, exact, level.top) }];
  }
  const { template } = level;
  if (owner !== undefined && span.start <= template.offset && span.end >= template.offset + template.source.length) {
    return [{ kind: "tag", tag: owner }];
  }
  const invalid = template.parts.some((part) => part.kind === "invalid" && part.span.start < span.end && span.start < part.span.end);
  return [{ kind: "wrap", span, top: level.top, invalid }];
}

function ownerTag(source: string, level: Level): Tag | undefined {
  return level.owner === undefined || level.parent === undefined ? undefined : tagOf(source, level.owner, level.parent.top);
}

function expandedRange({ template }: Level, selection: Selection): Span {
  let { start, end } = selection;
  for (const part of template.parts) {
    if (part.kind !== "text" && part.span.start < end && start < part.span.end) {
      start = Math.min(start, part.span.start);
      end = Math.max(end, part.span.end);
    }
  }
  return { start, end };
}

function tagsIn(source: string, { level, inTag }: Located, selection: Selection): Tag[] {
  if (inTag !== undefined) {
    return [tagOf(source, inTag, level.top)];
  }
  if (selection.start === selection.end) {
    const owner = ownerTag(source, level);
    return owner === undefined ? [] : [owner];
  }
  return level.template.parts
    .filter((part): part is TagPart => part.kind !== "text" && part.span.start < selection.end && selection.start < part.span.end)
    .map((part) => tagOf(source, part, level.top));
}

interface Line {
  start: number;
  end: number;
}

function lineTargets(source: string, located: Located, selection: Selection): LineTarget[] {
  const { level, range } = lineLevel(located, selection);
  return linesOf(source, level.template)
    .filter((line) => line.start <= range.end && range.start <= line.end)
    .map((line): LineTarget => {
      const parts = level.template.parts.filter((part) => part.span.start < line.end && line.start < part.span.end);
      const tags = parts.filter((part): part is TagPart => part.kind !== "text");
      const onlyTag =
        tags.length === 1 &&
        parts.every((part) => part.kind !== "text" || source.slice(Math.max(part.span.start, line.start), Math.min(part.span.end, line.end)).trim() === "");
      const [tag] = tags;
      return onlyTag && tag !== undefined ? { kind: "tag", tag: tagOf(source, tag, level.top) } : { kind: "text", span: line, top: level.top };
    });
}

function lineLevel({ level, inTag }: Located, selection: Selection): { level: Level; range: Selection } {
  if (inTag !== undefined) {
    return { level, range: inTag.span };
  }
  let current = level;
  let range: Selection = selection;
  while (current.owner !== undefined && current.parent !== undefined && !current.template.source.includes("\n")) {
    range = current.owner.span;
    current = current.parent;
  }
  return { level: current, range };
}

function linesOf(source: string, template: Template): Line[] {
  const start = template.offset;
  const end = template.offset + template.source.length;
  const breaks = template.parts.flatMap((part) => {
    if (part.kind !== "text") {
      return [];
    }
    const positions: number[] = [];
    for (let index = part.span.start; index < part.span.end; index++) {
      if (source.charAt(index) === "\n") {
        positions.push(index);
      }
    }
    return positions;
  });
  const lines: Line[] = [];
  let lineStart = start;
  for (const position of breaks) {
    lines.push({ start: lineStart, end: position });
    lineStart = position + 1;
  }
  lines.push({ start: lineStart, end });
  return lines;
}

function tagOf(source: string, part: TagPart, top: boolean): Tag {
  const slice = (span: Span) => source.slice(span.start, span.end);
  switch (part.kind) {
    case "invalid":
      return { span: part.span, head: "", headStart: part.span.start, sigil: "$", options: [], canBeTag: false, invalid: true, top };
    case "expression": {
      const raw = rawStringOf(source, part.expression);
      return {
        span: part.span,
        head: slice(part.expression.span),
        headStart: part.expression.span.start,
        sigil: "$",
        ...(raw === undefined ? {} : { raw }),
        options: markupOptions(source, part.options),
        canBeTag: true,
        top,
      };
    }
    case "declaration": {
      const { declaration } = part;
      const headStart = (declaration.nameSpan ?? declaration.expression.span).start;
      return {
        span: part.span,
        head: source.slice(headStart, declaration.expression.span.end),
        headStart,
        sigil: "@",
        options: markupOptions(source, declaration.options),
        canBeTag: declarationSubject(declaration) === "value",
        ...(declaration.options === undefined ? {} : { hasOptionList: true as const }),
        top,
      };
    }
  }
}

function rawStringOf(source: string, expression: Expression): { text: string; start: number } | undefined {
  const isString = expression.kind === "template" || (expression.kind === "literal" && typeof expression.value === "string");
  return isString ? { text: source.slice(expression.span.start + 1, expression.span.end - 1), start: expression.span.start + 1 } : undefined;
}

function markupOptions(source: string, entries: readonly OptionEntry[] = []): MarkupOption[] {
  const slice = (span: Span) => source.slice(span.start, span.end);
  return entries.map((entry): MarkupOption => {
    if (entry.kind === "map") {
      return { kind: "map", text: slice(entry.span) };
    }
    return entry.value === undefined ? { kind: "option", name: entry.name } : { kind: "option", name: entry.name, text: slice(entry.value.span) };
  });
}

function isOption(option: MarkupOption, name: string) {
  return option.kind === "option" && option.name === name;
}

function optionText(tag: Tag, name: string) {
  return tag.options.find((option) => isOption(option, name))?.text;
}

function styleOf(target: SpanTarget | LineTarget): StyleSource | undefined {
  if (target.kind !== "tag") {
    return EMPTY_STYLE;
  }
  return target.tag.invalid ? undefined : parseStyleSource(optionText(target.tag, "style") ?? "");
}

function commonReferences(styles: readonly StyleSource[]): ReadonlySet<string> {
  const [first, ...rest] = styles;
  if (first === undefined) {
    return new Set();
  }
  return new Set(first.references.filter((key) => rest.every((style) => style.references.includes(key))));
}

function commonColor(styles: readonly StyleSource[], property: MarkupColor): string | undefined {
  const keys = new Set(
    styles.map((style) => {
      const value = literalValueOf(style.entries.get(property));
      return value !== undefined && isReferenceValue(value) ? value.key : undefined;
    }),
  );
  const [key] = keys;
  return keys.size === 1 ? key : undefined;
}

function editsFor(
  source: string,
  located: Located,
  selection: Selection,
  spans: readonly SpanTarget[],
  lines: readonly LineTarget[],
  state: MarkupState,
  action: MarkupAction,
  options: MarkupOptions,
): Edit[] {
  switch (action.kind) {
    case "style": {
      const active = state.references.has(action.key);
      return spanEdits(source, spans, (style) => withReference(style, action.key, !active));
    }
    case "color":
      return spanEdits(source, spans, (style) => withEntry(style, action.property, action.key));
    case "tag":
      return spans.flatMap((target): Edit[] => {
        if (action.key === undefined) {
          return target.kind === "tag" && optionText(target.tag, "display") === sourceLiteral(TAG_DISPLAY)
            ? [
                tagEdit(
                  source,
                  withStyleOption(withoutTag(target.tag), (style) => withEntry(style, "background", undefined)),
                ),
              ]
            : [];
        }
        const tagged = (tag: Tag) =>
          withStyleOption(withOption(tag, "display", sourceLiteral(TAG_DISPLAY)), (style) => withEntry(style, "background", action.key));
        return [target.kind === "tag" ? tagEdit(source, tagged(target.tag)) : wrapEdit(source, target.span, target.top, (tag) => tagged(tag))];
      });
    case "clear":
      return tagsIn(source, located, selection)
        .filter((tag) => !tag.invalid)
        .map((tag) => {
          const unstyled = withOption(tag, "style", undefined);
          return tagEdit(source, optionText(unstyled, "display") === sourceLiteral(TAG_DISPLAY) ? withoutTag(unstyled) : unstyled);
        });
    case "insert": {
      const text = action.block === true ? onOwnLine(source, selection, action.text) : action.text;
      return [{ span: selection, text, mapInside: () => text.length }];
    }
    case "lineStyle":
      return lineEdits(source, lines, action.key !== undefined, (style) => {
        const kept = style.references.filter((key) => !options.blockStyles.has(key));
        return { ...style, references: action.key === undefined ? kept : [action.key, ...kept] };
      });
    case "lineToggle": {
      const active = state.lineReferences.has(action.key);
      return lineEdits(source, lines, !active, (style) => withReference(style, action.key, !active));
    }
    case "list": {
      const keys = listKeys(action.list);
      const active =
        lines.length > 0 && keys.some((key) => state.lineReferences.has(key)) && lines.every((line) => listLevelOf(line, action.list) !== undefined);
      return lineEdits(source, lines, !active, (style) => {
        const level = listLevelOf(style, action.list === "bullet" ? "number" : "bullet") ?? listLevelOf(style, action.list) ?? 1;
        const kept = style.references.filter((key) => !options.blockStyles.has(key));
        return { ...style, references: active ? kept : [listKey(action.list, level), ...kept] };
      });
    }
    case "indent":
      return lineEdits(source, lines, false, (style) => ({
        ...style,
        references: style.references.map((key) => {
          const list = listOfKey(key);
          return list === undefined ? key : listKey(list.list, Math.min(LIST_LEVELS, Math.max(1, list.level + action.step)));
        }),
      }));
  }
}

export function listKey(list: MarkupList, level: number) {
  return `${LIST_PREFIXES[list]}${level}`;
}

function listKeys(list: MarkupList) {
  return Array.from({ length: LIST_LEVELS }, (_, index) => listKey(list, index + 1));
}

export function listOfKey(key: string): { list: MarkupList; level: number } | undefined {
  for (const list of ["bullet", "number"] as const) {
    const level = listKeys(list).indexOf(key);
    if (level !== -1) {
      return { list, level: level + 1 };
    }
  }
  return undefined;
}

function listLevelOf(target: LineTarget | StyleSource, list: MarkupList): number | undefined {
  const style = "references" in target ? target : styleOf(target);
  const found = style?.references.map(listOfKey).find((entry) => entry?.list === list);
  return found?.level;
}

function withReference(style: StyleSource, key: string, included: boolean): StyleSource {
  const others = style.references.filter((reference) => reference !== key);
  return { ...style, references: included ? [...others, key] : others };
}

function withEntry(style: StyleSource, property: string, key: string | undefined): StyleSource {
  const source = withStyleEntry(styleSourceText([], style.entriesSource), property, key === undefined ? undefined : referenceValue("color", key));
  return { ...style, entriesSource: source, entries: parseStyleSource(source)?.entries ?? new Map() };
}

function styleText(style: StyleSource) {
  return styleSourceText(style.references, style.entries.size === 0 ? "" : style.entriesSource);
}

function spanEdits(source: string, spans: readonly SpanTarget[], change: (style: StyleSource) => StyleSource): Edit[] {
  return spans.map((target) =>
    target.kind === "tag"
      ? tagEdit(source, withStyleOption(target.tag, change))
      : wrapEdit(source, target.span, target.top, (tag) => withStyleOption(tag, change)),
  );
}

function lineEdits(source: string, lines: readonly LineTarget[], wrapText: boolean, change: (style: StyleSource) => StyleSource): Edit[] {
  return lines.flatMap((line): Edit[] => {
    if (line.kind === "text") {
      return wrapText ? [wrapEdit(source, line.span, line.top, (tag) => withStyleOption(tag, change))] : [];
    }
    return line.tag.invalid || styleOf(line) === undefined ? [] : [tagEdit(source, withStyleOption(line.tag, change))];
  });
}

function withStyleOption(tag: Tag, change: (style: StyleSource) => StyleSource): Tag {
  const current = parseStyleSource(optionText(tag, "style") ?? "");
  if (current === undefined) {
    return tag;
  }
  const text = styleText(change(current));
  return withOption(tag, "style", text === "" ? undefined : text);
}

function withoutTag(tag: Tag): Tag {
  return withOption(withOption(tag, "display", undefined), "tooltip", undefined);
}

function withOption(tag: Tag, name: string, text: string | undefined): Tag {
  const index = tag.options.findIndex((option) => isOption(option, name));
  const others = tag.options.filter((option) => !isOption(option, name));
  if (text === undefined) {
    return { ...tag, options: others };
  }
  const option: MarkupOption = { kind: "option", name, text };
  const lastMap = tag.options.findLastIndex((entry) => entry.kind === "map");
  const options = index === -1 || index < lastMap ? [...others, option] : tag.options.with(index, option);
  return { ...tag, options };
}

function wrapEdit(source: string, span: Span, top: boolean, style: (tag: Tag) => Tag): Edit {
  const text = source.slice(span.start, span.end);
  const raw = top ? templateTextToStringRaw(text) : text;
  const wrapper: Tag = {
    span,
    head: `"${raw}"`,
    headStart: span.start,
    sigil: "$",
    raw: { text: raw, start: span.start + WRAPPER_HEAD.length },
    options: [],
    canBeTag: true,
    top,
  };
  const serialized = serialize(style(wrapper));
  return {
    span,
    text: serialized.text,
    mapInside: (position) =>
      WRAPPER_HEAD.length + (top ? templateTextToStringRaw(source.slice(span.start, position)) : source.slice(span.start, position)).length,
  };
}

function tagEdit(source: string, tag: Tag): Edit {
  const serialized = serialize(tag);
  return {
    span: tag.span,
    text: serialized.text,
    mapInside: (position) => {
      if (serialized.unwrapped && tag.raw !== undefined) {
        const before = source.slice(tag.raw.start, Math.max(tag.raw.start, Math.min(position, tag.raw.start + tag.raw.text.length)));
        return (tag.top ? stringRawToTemplateText(before) : before).length;
      }
      return Math.min(Math.max(2, 2 + position - tag.headStart), 2 + tag.head.length);
    },
  };
}

function serialize(tag: Tag): { text: string; unwrapped: boolean } {
  if (tag.raw !== undefined && tag.options.length === 0 && tag.sigil === "$") {
    return { text: tag.top ? stringRawToTemplateText(tag.raw.text) : tag.raw.text, unwrapped: true };
  }
  const options = tag.options.map((option) => {
    if (option.kind === "map") {
      return option.text;
    }
    return option.text === undefined ? option.name : `${option.name}: ${option.text}`;
  });
  if (options.length === 0) {
    return { text: `${tag.sigil}{${tag.head}${tag.hasOptionList ? ";" : ""}}`, unwrapped: false };
  }
  return { text: `${tag.sigil}{${tag.head}; ${options.join(", ")}}`, unwrapped: false };
}

function applyEdits(source: string, selection: Selection, edits: readonly Edit[]): MarkupEdit {
  const sorted = [...edits].sort((first, second) => first.span.start - second.span.start);
  let result = "";
  let position = 0;
  const shifts: { span: Span; newStart: number; newEnd: number; edit: Edit }[] = [];
  for (const edit of sorted) {
    result += source.slice(position, edit.span.start);
    const newStart = result.length;
    result += edit.text;
    shifts.push({ span: edit.span, newStart, newEnd: result.length, edit });
    position = edit.span.end;
  }
  result += source.slice(position);
  const mapPosition = (offset: number, inside: (shift: (typeof shifts)[number]) => number) => {
    let delta = 0;
    for (const shift of shifts) {
      if (offset < shift.span.start) {
        break;
      }
      if (offset <= shift.span.end) {
        return inside(shift);
      }
      delta = shift.newEnd - shift.span.end;
    }
    return offset + delta;
  };
  if (selection.start !== selection.end) {
    return {
      source: result,
      selection: {
        start: mapPosition(selection.start, (shift) => (selection.start === shift.span.end ? shift.newEnd : shift.newStart)),
        end: mapPosition(selection.end, (shift) => (selection.end === shift.span.start ? shift.newStart : shift.newEnd)),
      },
    };
  }
  const caret = mapPosition(selection.start, (shift) => shift.newStart + Math.min(shift.edit.mapInside(selection.start), shift.newEnd - shift.newStart));
  return { source: result, selection: { start: caret, end: caret } };
}

export interface WrapperRange {
  from: number;
  to: number;
  contentFrom: number;
  contentTo: number;
  code: readonly Span[];
  escapes: readonly number[];
}

export function wrapperRanges(source: string, options: TemplateOptions): WrapperRange[] {
  return parseTemplate(source, options).parts.flatMap((part): WrapperRange[] => {
    if (part.kind !== "expression" || part.expression.span.start !== part.span.start + 2) {
      return [];
    }
    const raw = rawStringOf(source, part.expression);
    if (raw === undefined) {
      return [];
    }
    const contentFrom = raw.start;
    const contentTo = raw.start + raw.text.length;
    const code =
      part.expression.kind === "template" ? part.expression.template.parts.filter((nested) => nested.kind !== "text").map((nested) => nested.span) : [];
    return [{ from: part.span.start, to: part.span.end, contentFrom, contentTo, code, escapes: hiddenEscapes(source, contentFrom, contentTo, code) }];
  });
}

function hiddenEscapes(source: string, from: number, to: number, code: readonly Span[]): number[] {
  const escapes: number[] = [];
  for (let index = from; index < to; index++) {
    const inCode = code.find((span) => span.start <= index && index < span.end);
    if (inCode !== undefined) {
      index = inCode.end - 1;
      continue;
    }
    if (source.charAt(index) === "\\") {
      const next = source.charAt(index + 1);
      if (next === '"' || next === "\\") {
        escapes.push(index);
      }
      index++;
    }
  }
  return escapes;
}

export type BlockKey = "enter" | "lineBreak" | "backspace" | "delete" | "indent" | "outdent";

export function blockKeyEdit(source: string, selection: Selection, key: BlockKey, options: MarkupOptions): MarkupEdit | undefined {
  if (selection.start !== selection.end || (!options.blocks && key !== "backspace" && key !== "delete")) {
    return undefined;
  }
  const caret = selection.start;
  const wrapper = wrapperRanges(source, options).find((range) => range.contentFrom <= caret && caret <= range.contentTo);
  if (wrapper === undefined || wrapper.code.some((span) => span.start < caret && caret < span.end)) {
    return undefined;
  }
  const replace = (from: number, to: number, text: string, at: number): MarkupEdit => ({
    source: source.slice(0, from) + text + source.slice(to),
    selection: { start: at, end: at },
  });
  switch (key) {
    case "lineBreak":
      return replace(caret, caret, "\n", caret + 1);
    case "enter": {
      if (wrapper.contentFrom === wrapper.contentTo) {
        return replace(wrapper.from, wrapper.to, "", wrapper.from);
      }
      const head = source.slice(wrapper.from, wrapper.contentFrom);
      const tail = source.slice(wrapper.contentTo, wrapper.to);
      const inserted = `${tail}\n${head}`;
      return replace(caret, caret, inserted, caret + inserted.length);
    }
    case "backspace": {
      if (caret !== wrapper.contentFrom) {
        return isEscapeAt(source, caret - 2, wrapper.contentFrom) ? replace(caret - 2, caret, "", caret - 2) : undefined;
      }
      const markup = markupAt(source, selection, options);
      if (markup !== undefined && [...markup.state.lineReferences].some((reference) => options.blockStyles.has(reference))) {
        return markup.apply({ kind: "lineStyle", key: undefined });
      }
      return wrapper.from === 0 ? replace(0, 0, "", caret) : replace(wrapper.from - 1, wrapper.from, "", caret - 1);
    }
    case "delete": {
      if (caret !== wrapper.contentTo) {
        return isEscapeAt(source, caret, wrapper.contentFrom) ? replace(caret, caret + 2, "", caret) : undefined;
      }
      return wrapper.to >= source.length ? replace(caret, caret, "", caret) : replace(wrapper.to, wrapper.to + 1, "", caret);
    }
    case "indent":
    case "outdent": {
      const markup = markupAt(source, selection, options);
      const step = key === "indent" ? 1 : -1;
      const lists = [...(markup?.state.lineReferences ?? [])].flatMap((reference) => listOfKey(reference) ?? []);
      return markup === undefined || lists.length === 0 ? undefined : markup.apply({ kind: "indent", step });
    }
  }
}

function isEscapeAt(source: string, index: number, from: number) {
  if (index < from || source.charAt(index) !== "\\") {
    return false;
  }
  let backslashes = 0;
  for (let position = index; position >= from && source.charAt(position) === "\\"; position--) {
    backslashes++;
  }
  return backslashes % 2 === 1;
}

function onOwnLine(source: string, selection: Selection, text: string) {
  const before = selection.start > 0 && source.charAt(selection.start - 1) !== "\n" ? "\n" : "";
  const after = selection.end < source.length && source.charAt(selection.end) !== "\n" ? "\n" : "";
  return `${before}${text}${after}`;
}
