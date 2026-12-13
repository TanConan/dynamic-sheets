import type { Span } from "@/script/ast";
import { raise } from "@/script/errors";

const OPERATORS = [
  "+=",
  "-=",
  "*=",
  "/=",
  "==",
  "!=",
  "<=",
  ">=",
  "&&",
  "||",
  "+",
  "-",
  "*",
  "/",
  "%",
  "<",
  ">",
  "!",
  "?",
  ":",
  "(",
  ")",
  "{",
  "}",
  "[",
  "]",
  ".",
  ",",
  ";",
  "=",
  "#",
  "@",
] as const;

export type Operator = (typeof OPERATORS)[number];

export type Token =
  | { kind: "number"; value: number; text: string; span: Span }
  | { kind: "string"; value: string; text: string; span: Span }
  | { kind: "boolean"; value: boolean; text: string; span: Span }
  | { kind: "identifier"; text: string; span: Span }
  | { kind: "operator"; text: Operator; span: Span }
  | { kind: "end"; text: ""; span: Span };

const WHITESPACE = /\s+/y;
const NUMBER = /\d+(?:\.\d+)?/y;
const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_]*/y;

const STRING_ESCAPES: Record<string, string> = { n: "\n", t: "\t" };

export function tokenize(source: string, offset = 0): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  const spanTo = (end: number): Span => ({ start: offset + index, end: offset + end });

  while (index < source.length) {
    const whitespace = matchAt(WHITESPACE, source, index);
    if (whitespace) {
      index += whitespace.length;
      continue;
    }

    const number = matchAt(NUMBER, source, index);
    if (number) {
      tokens.push({ kind: "number", value: Number(number), text: number, span: spanTo(index + number.length) });
      index += number.length;
      continue;
    }

    const identifier = matchAt(IDENTIFIER, source, index);
    if (identifier) {
      const span = spanTo(index + identifier.length);
      if (identifier === "true" || identifier === "false") {
        tokens.push({ kind: "boolean", value: identifier === "true", text: identifier, span });
      } else {
        tokens.push({ kind: "identifier", text: identifier, span });
      }
      index += identifier.length;
      continue;
    }

    if (source[index] === '"') {
      const { value, end } = readString(source, index, offset);
      tokens.push({ kind: "string", value, text: source.slice(index, end), span: spanTo(end) });
      index = end;
      continue;
    }

    const operator = OPERATORS.find((candidate) => source.startsWith(candidate, index));
    if (operator) {
      tokens.push({ kind: "operator", text: operator, span: spanTo(index + operator.length) });
      index += operator.length;
      continue;
    }

    raise("unexpectedCharacter", { character: source.charAt(index) }, spanTo(index + 1));
  }

  tokens.push({ kind: "end", text: "", span: { start: offset + source.length, end: offset + source.length } });
  return tokens;
}

function matchAt(pattern: RegExp, source: string, index: number) {
  pattern.lastIndex = index;
  return pattern.exec(source)?.[0];
}

function readString(source: string, start: number, offset: number) {
  let value = "";
  let index = start + 1;

  while (index < source.length) {
    const char = source.charAt(index);
    if (char === '"') {
      return { value, end: index + 1 };
    }
    if (char === "\\" && index + 1 < source.length) {
      const escaped = source.charAt(index + 1);
      value += STRING_ESCAPES[escaped] ?? escaped;
      index += 2;
      continue;
    }
    value += char;
    index++;
  }

  return raise("unterminatedString", {}, { start: offset + start, end: offset + source.length });
}
