import {
  collectDependencies,
  optionEntryExpressions,
  templatePartExpressions,
  walkExpression,
  type Declaration,
  type Expression,
  type NamedDeclaration,
  type Span,
  type Template,
  type TemplatePart,
} from "@/script/ast";
import {
  presentDeclaration,
  presentInterpolation,
  validateDeclarationOptions,
  validateInterpolationOptions,
  type InlineControl,
  type ValuePresentation,
} from "@/script/controls";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import type { ImageSize } from "@/script/image-size";
import { numberParts, type NumberFormat } from "@/script/number-format";
import { parseDeclaration, parseExpression, parseInterpolation } from "@/script/parser";
import type { ValueStyle } from "@/script/style";
import { closingBraceOf, isTagStart, STRING_ESCAPES, stringEnd } from "@/script/scan";
import { containsTable, formatValue, isPresentedPart, joinParts, presentedPart, stringParts, trimParts, type StringPart, type Value } from "@/script/values";

export type { Template, TemplatePart } from "@/script/ast";

export interface TemplateOptions {
  allowDeclarations: boolean;
  sheetVariables?: boolean;
  declaresVariables?: boolean;
}

export type RenderedPart =
  | { kind: "text"; text: string; span: Span }
  | {
      kind: "value";
      text: string;
      value: Value;
      span: Span;
      control?: InlineControl;
      style?: ValueStyle;
      tag?: true;
      tooltip?: Value;
      imageSize?: ImageSize;
      errors?: ScriptError[];
    }
  | { kind: "error"; source: string; error: ScriptError; span: Span };

export type TagSigil = "$" | "@";

const WRAPPED_EXPRESSION = /^(\s*\$\{)([\s\S]*)\}\s*$/;

export function parseExpressionField(source: string): Result<Expression> {
  const match = WRAPPED_EXPRESSION.exec(source);
  const [, opening, inner] = match ?? [];
  return opening === undefined || inner === undefined ? parseExpression(source) : parseExpression(inner, opening.length);
}

export function parseTemplate(source: string, options: TemplateOptions): Template {
  const template = scanTemplate(source, 0, options, false);
  const declares = options.declaresVariables !== false;
  return { ...template, parts: template.parts.map((part) => withFixedDeclarations(part, template, declares)) };
}

export const TEMPLATE_CELL_OPTIONS: TemplateOptions = { allowDeclarations: true, declaresVariables: false };

const MAX_CACHED_CELLS = 2000;
const templateCells = new Map<string, Template>();

export function parseTemplateCell(source: string): Template {
  const cached = templateCells.get(source);
  if (cached !== undefined) {
    return cached;
  }
  if (templateCells.size >= MAX_CACHED_CELLS) {
    templateCells.clear();
  }
  const template = parseTemplate(source, TEMPLATE_CELL_OPTIONS);
  templateCells.set(source, template);
  return template;
}

export function parseTemplateString(raw: string, offset: number, options: TemplateOptions): Template {
  return scanTemplate(raw, offset, options, true);
}

function scanTemplate(source: string, offset: number, options: TemplateOptions, inString: boolean): Template {
  const parts: TemplatePart[] = [];
  let text = "";
  let textStart = 0;
  let index = 0;

  const flushText = (end: number) => {
    if (text !== "") {
      parts.push({ kind: "text", text, span: { start: offset + textStart, end: offset + end } });
    }
    text = "";
  };

  while (index < source.length) {
    const char = source.charAt(index);

    if (char === "\\" && isTagStart(source, index + 1)) {
      text += source.slice(index + 1, index + 3);
      index += 3;
      continue;
    }

    if (inString && char === "\\" && index + 1 < source.length) {
      const escaped = source.charAt(index + 1);
      text += STRING_ESCAPES[escaped] ?? escaped;
      index += 2;
      continue;
    }

    if (isTagStart(source, index)) {
      flushText(index);
      const closingIndex = closingBraceOf(source, index + 2);
      const span = { start: offset + index, end: offset + (closingIndex === undefined ? source.length : closingIndex + 1) };
      const sigil = char as TagSigil;

      parts.push(
        closingIndex === undefined
          ? invalidPart(source.slice(index), span, scriptError("unterminatedTemplate", {}, span))
          : parseTag(source.slice(index, closingIndex + 1), sigil, span, options),
      );

      index = span.end - offset;
      textStart = index;
      continue;
    }

    text += char;
    index++;
  }

  flushText(source.length);
  return { source, offset, parts };
}

function withFixedDeclarations(part: TemplatePart, template: Template, declares: boolean): TemplatePart {
  if (part.kind !== "expression" && part.kind !== "declaration") {
    return part;
  }
  const unfixed =
    part.kind === "expression"
      ? (unfixedDeclaration(part.expression, declares) ?? firstUnfixed(optionEntryExpressions(part.options)))
      : !declares && part.declaration.name !== undefined
        ? part.declaration
        : firstUnfixed(templatePartExpressions(part));
  return unfixed === undefined
    ? part
    : invalidPart(sourceAt(template, part.span), part.span, scriptError("declarationNotFixed", { name: unfixed.name }, unfixed.nameSpan));
}

function firstUnfixed(expressions: readonly Expression[]): NamedDeclaration | undefined {
  for (const expression of expressions) {
    const found = unfixedDeclaration(expression, false);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

function unfixedDeclaration(expression: Expression, wrapper: boolean): NamedDeclaration | undefined {
  if (expression.kind !== "template") {
    let found: NamedDeclaration | undefined;
    walkExpression(expression, (node) => {
      if (found === undefined && node !== expression && node.kind === "template") {
        found = unfixedDeclaration(node, false);
      }
    });
    return found;
  }
  for (const part of expression.template.parts) {
    if (part.kind === "declaration") {
      if (!wrapper && part.declaration.name !== undefined) {
        return part.declaration;
      }
      const nested = firstUnfixed(templatePartExpressions(part));
      if (nested !== undefined) {
        return nested;
      }
    } else if (part.kind === "expression") {
      const nested = unfixedDeclaration(part.expression, wrapper) ?? firstUnfixed(optionEntryExpressions(part.options));
      if (nested !== undefined) {
        return nested;
      }
    }
  }
  return undefined;
}

export type TagAtCaret = { kind: "text" } | { kind: "tag"; sigil: TagSigil; contentStart: number };

export function tagAt(source: string, caret: number): TagAtCaret {
  return tagInText(source, 0, caret, false);
}

function tagInText(source: string, from: number, caret: number, inString: boolean): TagAtCaret {
  let index = from;
  while (index < caret) {
    if (source.charAt(index) === "\\") {
      index += inString || isTagStart(source, index + 1) ? 2 : 1;
      continue;
    }
    if (isTagStart(source, index)) {
      const closingIndex = closingBraceOf(source, index + 2);
      if (closingIndex === undefined || closingIndex >= caret) {
        return caret >= index + 2 ? tagInCode(source, index + 2, caret, source.charAt(index) as TagSigil) : { kind: "text" };
      }
      index = closingIndex + 1;
      continue;
    }
    index++;
  }
  return { kind: "text" };
}

function tagInCode(source: string, contentStart: number, caret: number, sigil: TagSigil): TagAtCaret {
  let index = contentStart;
  while (index < caret) {
    if (source.charAt(index) === '"') {
      const end = stringEnd(source, index);
      if (end === undefined || end > caret) {
        const nested = tagInText(source, index + 1, caret, true);
        return nested.kind === "tag" ? nested : { kind: "tag", sigil, contentStart };
      }
      index = end;
      continue;
    }
    index++;
  }
  return { kind: "tag", sigil, contentStart };
}

export function templateDeclarations(template: Template): NamedDeclaration[] {
  return template.parts.flatMap((part) => {
    if (part.kind === "declaration") {
      return part.declaration.name === undefined ? [] : [part.declaration];
    }
    return part.kind === "expression" && part.expression.kind === "template" ? templateDeclarations(part.expression.template) : [];
  });
}

export function templateExpressions(template: Template): Expression[] {
  return template.parts.flatMap(templatePartExpressions);
}

export function templateDependencies(template: Template): string[] {
  const dependencies = new Set<string>();
  for (const part of template.parts) {
    if (part.kind === "expression") {
      [part.expression, ...optionEntryExpressions(part.options)].flatMap(collectDependencies).forEach((name) => dependencies.add(name));
    } else if (part.kind === "declaration") {
      const { name, options } = part.declaration;
      [...(name === undefined ? [] : [name]), ...optionEntryExpressions(options).flatMap(collectDependencies)].forEach((dependency) =>
        dependencies.add(dependency),
      );
    }
  }
  return [...dependencies];
}

export function renderTemplate(template: Template, scope: Scope): RenderedPart[] {
  return template.parts.map((part): RenderedPart => {
    switch (part.kind) {
      case "text":
        return part;
      case "invalid":
        return { kind: "error", source: part.source, error: part.error, span: part.span };
      case "expression":
        return withInlineTables(template, renderExpression(template, part, scope), false);
      case "declaration":
        return withInlineTables(template, renderDeclaration(template, part, scope), false);
    }
  });
}

export function renderInlineTemplate(template: Template, scope: Scope): RenderedPart[] {
  return renderTemplate(template, scope).map((part) => withInlineTables(template, part, true));
}

function withInlineTables(template: Template, part: RenderedPart, inline: boolean): RenderedPart {
  if (part.kind !== "value" || !(inline || part.tag === true) || !containsTable(part.value)) {
    return part;
  }
  return { kind: "error", source: sourceAt(template, part.span), error: scriptError("tableNotInline", {}, part.span), span: part.span };
}

export function renderTemplateToValue(template: Template, scope: Scope): Result<Value> {
  const parts: StringPart[] = [];
  for (const part of renderTemplate(template, scope)) {
    if (part.kind === "error") {
      return failure(part.error);
    }
    parts.push(...(part.kind === "text" ? [part.text] : presentedParts(part)));
  }
  return success(joinParts(parts));
}

export function templateStringValue(template: Template, scope: Scope): Result<Value> {
  const parts: StringPart[] = [];
  for (const part of renderTemplate(template, scope)) {
    if (part.kind === "error") {
      return failure(part.error);
    }
    parts.push(...(part.kind === "text" ? [part.text] : livePresentedParts(part)));
  }
  return success(joinParts(parts));
}

function livePresentedParts({ value, control, style, tag, tooltip, imageSize }: Extract<RenderedPart, { kind: "value" }>): readonly StringPart[] {
  if (style === undefined && tag === undefined && imageSize === undefined && control === undefined) {
    return stringParts(value);
  }
  return [
    presentedPart({
      content: control === undefined ? stringParts(value) : [],
      ...(control === undefined ? {} : { control }),
      ...(style === undefined ? {} : { style }),
      ...(tag === undefined ? {} : { tag }),
      ...(tooltip === undefined ? {} : { tooltip: stringParts(tooltip) }),
      ...(imageSize === undefined ? {} : { imageSize }),
    }),
  ];
}

function staticParts(parts: readonly StringPart[]): readonly StringPart[] {
  return parts.map((part) => {
    if (!isPresentedPart(part)) {
      return part;
    }
    const { style, tag, tooltip, imageSize } = part;
    return presentedPart({
      ...(part.control === undefined ? { content: staticParts(part.content) } : shownControl(part.control)),
      ...(style === undefined ? {} : { style }),
      ...(tag === undefined ? {} : { tag }),
      ...(tooltip === undefined ? {} : { tooltip }),
      ...(imageSize === undefined ? {} : { imageSize }),
    });
  });
}

export function richTextOf(parts: readonly RenderedPart[]): readonly StringPart[] {
  return trimParts(
    stringParts(joinParts(parts.flatMap((part) => (part.kind === "error" ? ["?"] : part.kind === "text" ? [part.text] : presentedParts(part))))),
  );
}

function presentedParts({ value, control, style, tag, tooltip, imageSize }: Extract<RenderedPart, { kind: "value" }>): readonly StringPart[] {
  const shown = control === undefined ? { content: staticParts(stringParts(value)) } : shownControl(control);
  if (style === undefined && tag === undefined && imageSize === undefined && shown.control === undefined) {
    return shown.content;
  }
  return [
    presentedPart({
      ...shown,
      ...(style === undefined ? {} : { style }),
      ...(tag === undefined ? {} : { tag }),
      ...(tooltip === undefined ? {} : { tooltip: stringParts(tooltip) }),
      ...(imageSize === undefined ? {} : { imageSize }),
    }),
  ];
}

function shownControl(control: InlineControl): { content: readonly StringPart[]; control?: InlineControl } {
  switch (control.kind) {
    case "checkbox": {
      const { name, kind, checked, display } = control;
      return { content: [], control: { ...(name === undefined ? {} : { name }), kind, checked, display } };
    }
    case "number": {
      if (control.display !== "progress") {
        return { content: numberParts(control.value, control.format) };
      }
      const { name, kind, value, range, display, segments, width, format } = control;
      return {
        content: [],
        control: {
          ...(name === undefined ? {} : { name }),
          kind,
          value,
          range,
          buttons: false,
          display,
          segments,
          width,
          ...(format === undefined ? {} : { format }),
        },
      };
    }
    case "choice":
      return { content: stringParts(control.choices.find((choice) => choice.key === control.value)?.label ?? control.value) };
  }
}

function parseTag(source: string, sigil: TagSigil, span: Span, options: TemplateOptions): TemplatePart {
  const innerStart = span.start + 2;
  const inner = source.slice(2, -1);

  const context = { sheetVariables: options.sheetVariables === true, controls: options.allowDeclarations };
  if (sigil === "$") {
    const result = parseInterpolation(inner, innerStart, context);
    if (!result.ok) {
      return invalidPart(source, span, result.error);
    }
    const optionsError = validateInterpolationOptions(result.value);
    return optionsError === undefined ? { kind: "expression", ...result.value, span } : invalidPart(source, span, optionsError);
  }

  if (!options.allowDeclarations) {
    return invalidPart(source, span, scriptError("declarationNotAllowed", {}, span));
  }

  const result = parseDeclaration(inner, innerStart, context);
  if (!result.ok) {
    return invalidPart(source, span, result.error);
  }
  const optionsError = validateDeclarationOptions(result.value);
  return optionsError === undefined ? { kind: "declaration", declaration: result.value, span } : invalidPart(source, span, optionsError);
}

function invalidPart(source: string, span: Span, error: ScriptError): TemplatePart {
  return { kind: "invalid", source, error, span };
}

function sourceAt(template: Template, { start, end }: Span) {
  return template.source.slice(start - template.offset, end - template.offset);
}

function renderExpression(template: Template, part: Extract<TemplatePart, { kind: "expression" }>, scope: Scope): RenderedPart {
  const result = evaluateExpression(part.expression, scope);
  return withPresentation(renderResult(template, part.span, result), presentInterpolation(part, sourceAt(template, part.expression.span), result, scope));
}

function renderDeclaration(template: Template, part: Extract<TemplatePart, { kind: "declaration" }>, scope: Scope): RenderedPart {
  const result = lookupDeclaration(part.declaration, scope);
  return withPresentation(renderResult(template, part.span, result), presentDeclaration(part.declaration, result, scope));
}

function withPresentation(rendered: RenderedPart, { control, style, tag, tooltip, imageSize, numberFormat, errors }: ValuePresentation): RenderedPart {
  if (rendered.kind !== "value") {
    return rendered;
  }
  return {
    ...rendered,
    ...(numberFormat === undefined || typeof rendered.value !== "number" ? {} : formattedValue(rendered.value, numberFormat)),
    ...(control === undefined ? {} : { control }),
    ...(style === undefined ? {} : { style }),
    ...(tag === undefined ? {} : { tag }),
    ...(tooltip === undefined ? {} : { tooltip }),
    ...(imageSize === undefined ? {} : { imageSize }),
    ...(errors.length === 0 ? {} : { errors }),
  };
}

function formattedValue(value: number, format: NumberFormat): { value: Value; text: string } {
  const formatted = joinParts(numberParts(value, format));
  return { value: formatted, text: formatValue(formatted) };
}

function lookupDeclaration(declaration: Declaration, scope: Scope): Result<Value> {
  if (declaration.name === undefined) {
    return evaluateExpression(declaration.expression, scope);
  }
  return scope.lookup(declaration.name) ?? failure(scriptError("unknownVariable", { name: declaration.name }, declaration.nameSpan));
}

function renderResult(template: Template, span: Span, result: Result<Value>): RenderedPart {
  return result.ok
    ? { kind: "value", text: formatValue(result.value), value: result.value, span }
    : { kind: "error", source: sourceAt(template, span), error: result.error, span };
}
