export const INDENT = "  ";

export interface TextSelection {
  start: number;
  end: number;
}

export interface TextReplacement {
  from: number;
  to: number;
  insert: string;
  selection: TextSelection;
}

const BLOCK_OPENING_AT_END = /\{\s*(?:\/\/.*)?$/;

function lineStartAt(source: string, offset: number) {
  return source.lastIndexOf("\n", offset - 1) + 1;
}

function lineEndAt(source: string, offset: number) {
  const end = source.indexOf("\n", offset);
  return end === -1 ? source.length : end;
}

function leadingWhitespace(line: string) {
  return /^[ \t]*/.exec(line)?.[0] ?? "";
}

export function indentLines(source: string, selection: TextSelection, outdent: boolean): TextReplacement {
  const lastOffset = selection.end > selection.start && source.charAt(selection.end - 1) === "\n" ? selection.end - 1 : selection.end;
  const from = lineStartAt(source, selection.start);
  const to = lineEndAt(source, lastOffset);
  const lines = source.slice(from, to).split("\n");
  const changes = lines.map((line) => {
    if (!outdent) {
      return INDENT.length;
    }
    const leading = leadingWhitespace(line);
    return -Math.min(leading.length, INDENT.length);
  });
  const insert = lines.map((line, index) => (outdent ? line.slice(-(changes[index] ?? 0)) : INDENT + line)).join("\n");
  const firstChange = changes[0] ?? 0;
  const total = changes.reduce((sum, change) => sum + change, 0);
  const start = Math.max(from, selection.start + firstChange);
  const end = selection.start === selection.end ? start : Math.max(start, selection.end + total);
  return { from, to, insert, selection: { start, end } };
}

export function lineBreak(source: string, selection: TextSelection): TextReplacement {
  const lineStart = lineStartAt(source, selection.start);
  const before = source.slice(lineStart, selection.start);
  const indent = leadingWhitespace(before) + (BLOCK_OPENING_AT_END.test(before) ? INDENT : "");
  const insert = `\n${indent}`;
  const caret = selection.start + insert.length;
  return { from: selection.start, to: selection.end, insert, selection: { start: caret, end: caret } };
}

export function closingBrace(source: string, selection: TextSelection): TextReplacement | undefined {
  if (selection.start !== selection.end) {
    return undefined;
  }
  const lineStart = lineStartAt(source, selection.start);
  const before = source.slice(lineStart, selection.start);
  if (before === "" || before.trim() !== "") {
    return undefined;
  }
  const insert = `${before.slice(0, Math.max(0, before.length - INDENT.length))}}`;
  const caret = lineStart + insert.length;
  return { from: lineStart, to: selection.start, insert, selection: { start: caret, end: caret } };
}
