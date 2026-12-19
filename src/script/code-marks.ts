import type { Span } from "@/script/ast";
import { capture, type ScriptError } from "@/script/errors";
import { bodyLines, type BodyLine } from "@/script/function-body";
import { tokenize, type Token } from "@/script/lexer";
import { STATEMENT_KEYWORDS } from "@/script/parser";
import { closingBraceOf, isTagStart } from "@/script/scan";

export type CodeMarkKind = "keyword" | "sheet" | "string" | "number" | "comment" | "error";

export interface CodeMark {
  span: Span;
  mark: CodeMarkKind;
}

const KEYWORDS: ReadonlySet<string> = new Set(STATEMENT_KEYWORDS);
const WRAPPED_EXPRESSION = /^(\s*\$\{)([\s\S]*)\}\s*$/;

export function functionBodyMarks(source: string, errors: readonly ScriptError[] = []): CodeMark[] {
  return [...bodyLines(source).flatMap((line) => lineMarks(source, line)), ...errorMarks(source, errors)];
}

export function expressionMarks(source: string, errors: readonly ScriptError[] = []): CodeMark[] {
  const [, opening, inner] = WRAPPED_EXPRESSION.exec(source) ?? [];
  const code = opening === undefined || inner === undefined ? { text: source, start: 0 } : { text: inner, start: opening.length };
  return [...tokenMarks(code.text, code.start), ...errorMarks(source, errors)];
}

function errorMarks(source: string, errors: readonly ScriptError[]): CodeMark[] {
  return errors.flatMap(({ span }) => {
    if (span === undefined) {
      return [];
    }
    const end = Math.min(source.length, span.end === span.start ? span.end + 1 : span.end);
    return end > span.start ? [{ span: { start: span.start, end }, mark: "error" as const }] : [];
  });
}

function lineMarks(source: string, line: BodyLine): CodeMark[] {
  const comment = line.comment === undefined ? [] : [{ span: line.comment, mark: "comment" as const }];
  return [...tokenMarks(source.slice(line.code.start, line.code.end), line.code.start), ...comment];
}

function tokenMarks(code: string, start: number): CodeMark[] {
  const tokens = capture(() => tokenize(code, start));
  return tokens.ok ? tokens.value.flatMap((token, index) => tokenMark(token, tokens.value[index + 1])) : [];
}

function tokenMark(token: Token, next: Token | undefined): CodeMark[] {
  switch (token.kind) {
    case "string":
      return token.template === true ? templateStringMarks(token.text, token.span.start) : [{ span: token.span, mark: "string" }];
    case "number":
      return [{ span: token.span, mark: "number" }];
    case "boolean":
      return [{ span: token.span, mark: "keyword" }];
    case "identifier":
      return KEYWORDS.has(token.text) ? [{ span: token.span, mark: "keyword" }] : [];
    case "operator":
      return token.text === "@" && next?.kind === "identifier" && next.span.start === token.span.end
        ? [{ span: { start: token.span.start, end: next.span.end }, mark: "sheet" }]
        : [];
    case "end":
      return [];
  }
}

function templateStringMarks(text: string, start: number): CodeMark[] {
  const marks: CodeMark[] = [];
  let textStart = 0;
  let index = 1;
  while (index < text.length - 1) {
    if (text.charAt(index) === "\\") {
      index += 2;
      continue;
    }
    if (isTagStart(text, index)) {
      const closing = closingBraceOf(text, index + 2);
      if (closing === undefined) {
        break;
      }
      marks.push({ span: { start: start + textStart, end: start + index }, mark: "string" });
      marks.push(...tokenMarks(text.slice(index + 2, closing), start + index + 2));
      index = closing + 1;
      textStart = index;
      continue;
    }
    index++;
  }
  marks.push({ span: { start: start + textStart, end: start + text.length }, mark: "string" });
  return marks.filter((mark) => mark.span.end > mark.span.start);
}
