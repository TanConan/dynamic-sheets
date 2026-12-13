import type { OptionEntry, Span } from "@/script/ast";
import { declarationSubject } from "@/script/controls";
import { TAG_DISPLAY } from "@/script/displays";
import { literalValueOf, parseMapLiteral, withMapEntry, type MapLiteral } from "@/script/map-literal";
import { parseTemplate, type TemplateOptions, type TemplatePart } from "@/script/template";
import { isReferenceValue, referenceValue, sourceLiteral, type Value } from "@/script/values";

export type MarkupToggle = "fontWeight" | "fontStyle";

export type MarkupColor = "color" | "background";

export type MarkupAction =
  | { kind: "toggle"; property: MarkupToggle }
  | { kind: "color"; property: MarkupColor; key: string | undefined }
  | { kind: "tag"; key: string | undefined }
  | { kind: "clear" };

export type MarkupBlock = "computedStyle" | "invalidTag";

export interface MarkupState {
  bold: boolean;
  italic: boolean;
  color: string | undefined;
  background: string | undefined;
  tag: boolean;
  tagAllowed: boolean;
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

type MarkupOption = { kind: "option"; name: string; text?: string } | { kind: "map"; text: string };

interface Target {
  span: Span;
  head: string;
  sigil: "$" | "@";
  literalText?: string;
  options: MarkupOption[];
  canBeTag: boolean;
  hasOptionList?: true;
  invalid?: true;
}

const TOGGLE_VALUES: Record<MarkupToggle, string> = { fontWeight: "bold", fontStyle: "italic" };
const ESCAPED_TAG_START = /\\([$@]\{)/g;
const TAG_START = /([$@]\{)/g;

export function markupAt(source: string, selection: Selection, options: TemplateOptions): Markup | undefined {
  const targets = targetsIn(source, selection, options);
  if (targets.length === 0) {
    return undefined;
  }
  const styles = targets.map((target) => (target.invalid ? undefined : parseMapLiteral(optionText(target, "style") ?? "")));
  const blocked: MarkupBlock | undefined = targets.some((target) => target.invalid) ? "invalidTag" : styles.includes(undefined) ? "computedStyle" : undefined;
  const literalStyles = styles.filter((style): style is MapLiteral => style !== undefined);
  const state: MarkupState = {
    bold: literalStyles.length > 0 && literalStyles.every((style) => literalValueOf(style.get("fontWeight")) === TOGGLE_VALUES.fontWeight),
    italic: literalStyles.length > 0 && literalStyles.every((style) => literalValueOf(style.get("fontStyle")) === TOGGLE_VALUES.fontStyle),
    color: commonColor(literalStyles, "color"),
    background: commonColor(literalStyles, "background"),
    tag: targets.every((target) => optionText(target, "display") === sourceLiteral(TAG_DISPLAY)),
    tagAllowed: targets.every((target) => target.canBeTag),
    ...(blocked === undefined ? {} : { blocked }),
  };
  return { state, apply: (action) => applyMarkup(source, selection, targets, state, action) };
}

function targetsIn(source: string, selection: Selection, options: TemplateOptions): Target[] {
  const { parts } = parseTemplate(source, options);
  if (selection.start === selection.end) {
    const part = parts.find(
      (candidate): candidate is Exclude<TemplatePart, { kind: "text" }> =>
        candidate.kind !== "text" && candidate.span.start < selection.start && selection.start < candidate.span.end,
    );
    return part === undefined ? [] : [tagTarget(source, part)];
  }
  return parts.flatMap((part): Target[] => {
    const start = Math.max(part.span.start, selection.start);
    const end = Math.min(part.span.end, selection.end);
    if (start >= end) {
      return [];
    }
    if (part.kind !== "text") {
      return [tagTarget(source, part)];
    }
    const text = source.slice(start, end).replace(ESCAPED_TAG_START, "$1");
    return text.trim() === "" ? [] : [textTarget({ start, end }, text)];
  });
}

function textTarget(span: Span, text: string): Target {
  return { span, head: sourceLiteral(text), sigil: "$", literalText: text, options: [], canBeTag: true };
}

function tagTarget(source: string, part: Exclude<TemplatePart, { kind: "text" }>): Target {
  const slice = (span: Span) => source.slice(span.start, span.end);
  switch (part.kind) {
    case "invalid":
      return { span: part.span, head: "", sigil: "$", options: [], canBeTag: false, invalid: true };
    case "expression": {
      const literal = part.expression.kind === "literal" && typeof part.expression.value === "string" ? part.expression.value : undefined;
      return {
        span: part.span,
        head: slice(part.expression.span),
        sigil: "$",
        ...(literal === undefined ? {} : { literalText: literal }),
        options: markupOptions(source, part.options),
        canBeTag: true,
      };
    }
    case "declaration": {
      const { declaration } = part;
      return {
        span: part.span,
        head: source.slice((declaration.nameSpan ?? declaration.expression.span).start, declaration.expression.span.end),
        sigil: "@",
        options: markupOptions(source, declaration.options),
        canBeTag: declarationSubject(declaration) === "value",
        ...(declaration.options === undefined ? {} : { hasOptionList: true as const }),
      };
    }
  }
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

function optionText(target: Target, name: string) {
  return target.options.find((option) => isOption(option, name))?.text;
}

function commonColor(styles: readonly MapLiteral[], property: MarkupColor): string | undefined {
  const keys = new Set(
    styles.map((style) => {
      const value = literalValueOf(style.get(property));
      return value !== undefined && isReferenceValue(value) ? value.key : undefined;
    }),
  );
  const [key] = keys;
  return keys.size === 1 ? key : undefined;
}

function applyMarkup(source: string, selection: Selection, targets: readonly Target[], state: MarkupState, action: MarkupAction): MarkupEdit {
  const changed = targets.map((target) => (target.invalid ? target : changeTarget(target, state, action)));
  const first = targets[0] as Target;
  const start = first.span.start;
  const end = (targets.at(-1) as Target).span.end;
  let replacement = "";
  let position = start;
  targets.forEach((target, index) => {
    replacement += source.slice(position, target.span.start) + serialize(changed[index] as Target, source);
    position = target.span.end;
  });
  const result = source.slice(0, start) + replacement + source.slice(end);
  const replacedEnd = start + replacement.length;
  if (selection.start !== selection.end) {
    return { source: result, selection: { start, end: replacedEnd } };
  }
  const caret = Math.min(selection.start, result.charAt(replacedEnd - 1) === "}" ? replacedEnd - 1 : replacedEnd);
  return { source: result, selection: { start: caret, end: caret } };
}

function changeTarget(target: Target, state: MarkupState, action: MarkupAction): Target {
  switch (action.kind) {
    case "toggle": {
      const active = action.property === "fontWeight" ? state.bold : state.italic;
      return withStyle(target, action.property, active ? undefined : TOGGLE_VALUES[action.property]);
    }
    case "color":
      return withStyle(target, action.property, colorValue(action.key));
    case "tag": {
      if (action.key === undefined) {
        const isTag = optionText(target, "display") === sourceLiteral(TAG_DISPLAY);
        return isTag ? withStyle(withoutTag(target), "background", undefined) : target;
      }
      return withStyle(withOption(target, "display", sourceLiteral(TAG_DISPLAY)), "background", colorValue(action.key));
    }
    case "clear": {
      const unstyled = withOption(target, "style", undefined);
      return optionText(unstyled, "display") === sourceLiteral(TAG_DISPLAY) ? withoutTag(unstyled) : unstyled;
    }
  }
}

function withoutTag(target: Target): Target {
  return withOption(withOption(target, "display", undefined), "tooltip", undefined);
}

function colorValue(key: string | undefined) {
  return key === undefined ? undefined : referenceValue("color", key);
}

function withStyle(target: Target, property: string, value: Value | undefined): Target {
  const style = withMapEntry(optionText(target, "style") ?? "", property, value);
  return withOption(target, "style", style === "" ? undefined : style);
}

function withOption(target: Target, name: string, text: string | undefined): Target {
  const index = target.options.findIndex((option) => isOption(option, name));
  const others = target.options.filter((option) => !isOption(option, name));
  if (text === undefined) {
    return { ...target, options: others };
  }
  const option: MarkupOption = { kind: "option", name, text };
  const lastMap = target.options.findLastIndex((option) => option.kind === "map");
  const options = index === -1 || index < lastMap ? [...others, option] : target.options.with(index, option);
  return { ...target, options };
}

function serialize(target: Target, source: string): string {
  if (target.invalid) {
    return source.slice(target.span.start, target.span.end);
  }
  if (target.literalText !== undefined && target.options.length === 0) {
    return target.literalText.replace(TAG_START, "\\$1");
  }
  const options = target.options.map((option) => {
    if (option.kind === "map") {
      return option.text;
    }
    return option.text === undefined ? option.name : `${option.name}: ${option.text}`;
  });
  if (options.length === 0) {
    return `${target.sigil}{${target.head}${target.hasOptionList ? ";" : ""}}`;
  }
  return `${target.sigil}{${target.head}; ${options.join(", ")}}`;
}
