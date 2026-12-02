import { collectIdentifiers, type Declaration, type Expression, type Span } from "@/script/ast";
import { expressionControl, renderDeclarationControl, validateDeclarationOptions, type InlineControl } from "@/script/controls";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { parseDeclaration, parseExpression } from "@/script/parser";
import { formatValue, type Value } from "@/script/values";

export type TemplatePart =
  | { kind: "text"; text: string; span: Span }
  | { kind: "expression"; expression: Expression; span: Span }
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
  | { kind: "value"; text: string; value: Value; span: Span; control?: InlineControl; errors?: ScriptError[] }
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

export function templateDeclarations(template: Template): Declaration[] {
  return template.parts.flatMap((part) => (part.kind === "declaration" ? [part.declaration] : []));
}

export function templateExpressions(template: Template): Expression[] {
  return template.parts.flatMap((part) => {
    if (part.kind === "expression") {
      return [part.expression];
    }
    if (part.kind === "declaration") {
      const { expression, options = [] } = part.declaration;
      return [expression, ...options.flatMap((option) => (option.value === undefined ? [] : [option.value]))];
    }
    return [];
  });
}

export function templateDependencies(template: Template): string[] {
  const dependencies = new Set<string>();
  for (const part of template.parts) {
    if (part.kind === "expression") {
      collectIdentifiers(part.expression).forEach((name) => dependencies.add(name));
    } else if (part.kind === "declaration") {
      dependencies.add(part.declaration.name);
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

export function renderTemplateToString(template: Template, scope: Scope): Result<string> {
  let rendered = "";
  for (const part of renderTemplate(template, scope)) {
    if (part.kind === "error") {
      return failure(part.error);
    }
    rendered += part.text;
  }
  return success(rendered);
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
    const result = parseExpression(inner, innerStart);
    return result.ok ? { kind: "expression", expression: result.value, span } : invalidPart(source, span, result.error);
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
  const rendered = renderResult(template, part.span, evaluateExpression(part.expression, scope));
  if (rendered.kind !== "value") {
    return rendered;
  }
  const { start, end } = part.expression.span;
  const control = expressionControl(template.source.slice(start, end), rendered.value);
  return control === undefined ? rendered : { ...rendered, control };
}

function renderDeclaration(template: Template, part: Extract<TemplatePart, { kind: "declaration" }>, scope: Scope): RenderedPart {
  const result = lookupDeclaration(part.declaration, scope);
  const rendered = renderResult(template, part.span, result);
  if (rendered.kind !== "value") {
    return rendered;
  }
  const { control, errors } = renderDeclarationControl(part.declaration, result, scope);
  return { ...rendered, ...(control === undefined ? {} : { control }), ...(errors.length === 0 ? {} : { errors }) };
}

function lookupDeclaration(declaration: Declaration, scope: Scope): Result<Value> {
  return scope.lookup(declaration.name) ?? failure(scriptError("unknownVariable", { name: declaration.name }, declaration.nameSpan));
}

function renderResult(template: Template, span: Span, result: Result<Value>): RenderedPart {
  return result.ok
    ? { kind: "value", text: formatValue(result.value), value: result.value, span }
    : { kind: "error", source: template.source.slice(span.start, span.end), error: result.error, span };
}
