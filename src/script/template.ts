import {
  collectDependencies,
  optionEntryExpressions,
  type Declaration,
  type Expression,
  type NamedDeclaration,
  type OptionEntry,
  type Span,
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
import { formatValue, joinParts, presentedPart, stringParts, trimParts, type StringPart, type Value } from "@/script/values";

export type TemplatePart =
  | { kind: "text"; text: string; span: Span }
  | { kind: "expression"; expression: Expression; options?: OptionEntry[]; span: Span }
  | { kind: "declaration"; declaration: Declaration; span: Span }
  | { kind: "invalid"; source: string; error: ScriptError; span: Span };

export interface Template {
  source: string;
  parts: TemplatePart[];
}

export interface TemplateOptions {
  allowDeclarations: boolean;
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
  const parts: TemplatePart[] = [];
  let text = "";
  let textStart = 0;
  let index = 0;

  const flushText = (end: number) => {
    if (text !== "") {
      parts.push({ kind: "text", text, span: { start: textStart, end } });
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

    if (isTagStart(source, index)) {
      flushText(index);
      const closingIndex = findClosingBrace(source, index + 2);
      const span = { start: index, end: closingIndex === undefined ? source.length : closingIndex + 1 };
      const sigil = char as TagSigil;

      parts.push(
        closingIndex === undefined ? invalidPart(source, span, scriptError("unterminatedTemplate", {}, span)) : parseTag(source, sigil, span, options),
      );

      index = span.end;
      textStart = index;
      continue;
    }

    text += char;
    index++;
  }

  flushText(source.length);
  return { source, parts };
}

export type TagAtCaret = { kind: "text" } | { kind: "tag"; sigil: TagSigil; contentStart: number };

export function tagAt(source: string, caret: number): TagAtCaret {
  let index = 0;
  while (index < caret) {
    if (source.charAt(index) === "\\" && isTagStart(source, index + 1)) {
      index += 3;
      continue;
    }
    if (isTagStart(source, index)) {
      const closingIndex = findClosingBrace(source, index + 2);
      if (closingIndex === undefined || closingIndex >= caret) {
        return caret >= index + 2 ? { kind: "tag", sigil: source.charAt(index) as TagSigil, contentStart: index + 2 } : { kind: "text" };
      }
      index = closingIndex + 1;
      continue;
    }
    index++;
  }
  return { kind: "text" };
}

export function templateDeclarations(template: Template): NamedDeclaration[] {
  return template.parts.flatMap((part) => (part.kind === "declaration" && part.declaration.name !== undefined ? [part.declaration] : []));
}

export function templateExpressions(template: Template): Expression[] {
  return template.parts.flatMap((part) => {
    if (part.kind === "expression") {
      return [part.expression, ...optionEntryExpressions(part.options)];
    }
    if (part.kind === "declaration") {
      return [part.declaration.expression, ...optionEntryExpressions(part.declaration.options)];
    }
    return [];
  });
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
        return renderExpression(template, part, scope);
      case "declaration":
        return renderDeclaration(template, part, scope);
    }
  });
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

export function richTextOf(parts: readonly RenderedPart[]): readonly StringPart[] {
  return trimParts(
    stringParts(joinParts(parts.flatMap((part) => (part.kind === "error" ? ["?"] : part.kind === "text" ? [part.text] : presentedParts(part))))),
  );
}

function presentedParts({ value, control, style, tag, tooltip, imageSize }: Extract<RenderedPart, { kind: "value" }>): readonly StringPart[] {
  const shown = control === undefined ? { content: stringParts(value) } : shownControl(control);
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

function isTagStart(source: string, index: number) {
  const char = source.charAt(index);
  return (char === "$" || char === "@") && source.charAt(index + 1) === "{";
}

function findClosingBrace(source: string, from: number): number | undefined {
  let inString = false;
  let depth = 0;

  for (let index = from; index < source.length; index++) {
    const char = source.charAt(index);
    if (inString) {
      if (char === "\\") {
        index++;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth++;
    } else if (char === "}") {
      if (depth === 0) {
        return index;
      }
      depth--;
    }
  }

  return undefined;
}

function parseTag(source: string, sigil: TagSigil, span: Span, options: TemplateOptions): TemplatePart {
  const innerStart = span.start + 2;
  const inner = source.slice(innerStart, span.end - 1);

  if (sigil === "$") {
    const result = parseInterpolation(inner, innerStart);
    if (!result.ok) {
      return invalidPart(source, span, result.error);
    }
    const optionsError = validateInterpolationOptions(result.value);
    return optionsError === undefined ? { kind: "expression", ...result.value, span } : invalidPart(source, span, optionsError);
  }

  if (!options.allowDeclarations) {
    return invalidPart(source, span, scriptError("declarationNotAllowed", {}, span));
  }

  const result = parseDeclaration(inner, innerStart);
  if (!result.ok) {
    return invalidPart(source, span, result.error);
  }
  const optionsError = validateDeclarationOptions(result.value);
  return optionsError === undefined ? { kind: "declaration", declaration: result.value, span } : invalidPart(source, span, optionsError);
}

function invalidPart(source: string, span: Span, error: ScriptError): TemplatePart {
  return { kind: "invalid", source: source.slice(span.start, span.end), error, span };
}

function renderExpression(template: Template, part: Extract<TemplatePart, { kind: "expression" }>, scope: Scope): RenderedPart {
  const result = evaluateExpression(part.expression, scope);
  const { start, end } = part.expression.span;
  return withPresentation(renderResult(template, part.span, result), presentInterpolation(part, template.source.slice(start, end), result, scope));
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
    : { kind: "error", source: template.source.slice(span.start, span.end), error: result.error, span };
}
