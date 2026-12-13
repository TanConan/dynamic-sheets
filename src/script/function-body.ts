import type { Branch, FunctionLine, Span, Statement } from "@/script/ast";
import { capture, scriptError, type ScriptError } from "@/script/errors";
import { tokenize, type Token } from "@/script/lexer";
import { parseFunctionLine, STATEMENT_KEYWORDS } from "@/script/parser";

export interface BodyLine {
  number: number;
  start: number;
  code: Span;
  comment?: Span;
}

export interface ParsedBody {
  source: string;
  statements: Statement[];
  errors: ScriptError[];
}

type IfStatement = Extract<Statement, { kind: "if" }>;

interface OpenBlock {
  statement?: IfStatement;
  body: Statement[];
  closedByElse: boolean;
}

const COMMENT_START = "//";

export function bodyLines(source: string): BodyLine[] {
  let start = 0;
  return source.split("\n").map((text, index) => {
    const line = lineOf(text, start, index + 1);
    start += text.length + 1;
    return line;
  });
}

function lineOf(text: string, start: number, number: number): BodyLine {
  const commentIndex = commentStart(text);
  const codeText = commentIndex === undefined ? text : text.slice(0, commentIndex);
  const leading = codeText.length - codeText.trimStart().length;
  const code = { start: start + leading, end: start + codeText.trimEnd().length };
  const normalizedCode = code.end < code.start ? { start: code.start, end: code.start } : code;
  return commentIndex === undefined
    ? { number, start, code: normalizedCode }
    : { number, start, code: normalizedCode, comment: { start: start + commentIndex, end: start + text.length } };
}

export function commentStart(text: string): number | undefined {
  let inString = false;
  for (let index = 0; index < text.length; index++) {
    const char = text.charAt(index);
    if (inString) {
      if (char === "\\") {
        index++;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
    } else if (text.startsWith(COMMENT_START, index)) {
      return index;
    }
  }
  return undefined;
}

export function lineNumberAt(source: string, offset: number) {
  return source.slice(0, offset).split("\n").length;
}

export function parseFunctionBody(source: string): ParsedBody {
  const root: Statement[] = [];
  const stack: OpenBlock[] = [];
  const errors: ScriptError[] = [];
  const current = () => stack.at(-1)?.body ?? root;

  for (const line of bodyLines(source)) {
    const code = source.slice(line.code.start, line.code.end);
    if (code === "") {
      continue;
    }
    const parsed = parseFunctionLine(code, line.code.start);
    if (!parsed.ok) {
      errors.push(parsed.error);
      keepBlockStructure(code, stack);
      continue;
    }
    const error = placeLine(parsed.value, { span: line.code, line: line.number }, stack, current());
    if (error !== undefined) {
      errors.push(error);
    }
  }

  for (const block of stack) {
    errors.push(scriptError("unclosedBlock", {}, block.statement?.span));
  }
  return { source, statements: root, errors };
}

function keepBlockStructure(code: string, stack: OpenBlock[]) {
  if (code.startsWith("}")) {
    stack.pop();
  }
  if (code.endsWith("{")) {
    stack.push({ body: [], closedByElse: false });
  }
}

function placeLine(line: FunctionLine, place: { span: Span; line: number }, stack: OpenBlock[], target: Statement[]): ScriptError | undefined {
  switch (line.kind) {
    case "let":
    case "assign":
    case "call":
      target.push({ ...line, ...place });
      return undefined;
    case "if": {
      const branch: Branch = { condition: line.condition, body: [] };
      const statement: IfStatement = { kind: "if", branches: [branch], ...place };
      target.push(statement);
      stack.push({ statement, body: branch.body, closedByElse: false });
      return undefined;
    }
    case "else-if":
    case "else": {
      const block = stack.pop();
      if (block === undefined || block.closedByElse) {
        stack.push({ body: [], closedByElse: true });
        return scriptError("unexpectedClosing", {}, place.span);
      }
      const statement = block.statement;
      if (statement === undefined) {
        stack.push({ body: [], closedByElse: line.kind === "else" });
        return undefined;
      }
      if (line.kind === "else") {
        statement.otherwise = [];
        stack.push({ statement, body: statement.otherwise, closedByElse: true });
        return undefined;
      }
      const branch: Branch = { condition: line.condition, body: [] };
      statement.branches.push(branch);
      stack.push({ statement, body: branch.body, closedByElse: false });
      return undefined;
    }
    case "close":
      return stack.pop() === undefined ? scriptError("unexpectedClosing", {}, place.span) : undefined;
  }
}

export type BodyMark = "keyword" | "sheet" | "string" | "number" | "comment" | "error";

export interface BodySegment {
  text: string;
  marks: BodyMark[];
}

const KEYWORDS: ReadonlySet<string> = new Set(STATEMENT_KEYWORDS);

export function highlightFunctionBody(source: string, errors: readonly ScriptError[] = []): BodySegment[] {
  const marks = [...bodyLines(source).flatMap((line) => lineMarks(source, line)), ...errorMarks(source, errors)];
  const boundaries = [...new Set([0, source.length, ...marks.flatMap(({ span }) => [span.start, span.end])])]
    .filter((offset) => offset >= 0 && offset <= source.length)
    .sort((a, b) => a - b);
  return boundaries.slice(0, -1).map((start, index) => {
    const end = boundaries[index + 1] ?? source.length;
    const covering = marks.filter(({ span }) => span.start <= start && span.end >= end).map(({ mark }) => mark);
    return { text: source.slice(start, end), marks: [...new Set(covering)] };
  });
}

function errorMarks(source: string, errors: readonly ScriptError[]): { span: Span; mark: BodyMark }[] {
  return errors.flatMap(({ span }) => {
    if (span === undefined) {
      return [];
    }
    const end = Math.min(source.length, span.end === span.start ? span.end + 1 : span.end);
    return end > span.start ? [{ span: { start: span.start, end }, mark: "error" as const }] : [];
  });
}

function lineMarks(source: string, line: BodyLine): { span: Span; mark: BodyMark }[] {
  const comment = line.comment === undefined ? [] : [{ span: line.comment, mark: "comment" as const }];
  const tokens = capture(() => tokenize(source.slice(line.code.start, line.code.end), line.code.start));
  if (!tokens.ok) {
    return comment;
  }
  return [...tokens.value.flatMap((token, index) => tokenMark(token, tokens.value[index + 1])), ...comment];
}

function tokenMark(token: Token, next: Token | undefined): { span: Span; mark: BodyMark }[] {
  switch (token.kind) {
    case "string":
      return [{ span: token.span, mark: "string" }];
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
