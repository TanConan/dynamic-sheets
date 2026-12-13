import { describe, expect, it } from "vitest";

import { closingBrace, indentLines, lineBreak, type TextReplacement } from "@/script/code-editing";

function apply(source: string, replacement: TextReplacement) {
  return source.slice(0, replacement.from) + replacement.insert + source.slice(replacement.to);
}

describe("indentLines", () => {
  it("indents the current line and moves the caret along", () => {
    const source = "a\nb\nc";
    const replacement = indentLines(source, { start: 3, end: 3 }, false);
    expect(apply(source, replacement)).toBe("a\n  b\nc");
    expect(replacement.selection).toEqual({ start: 5, end: 5 });
  });

  it("indents every selected line and keeps them selected", () => {
    const source = "a\nb\nc";
    const replacement = indentLines(source, { start: 0, end: 3 }, false);
    expect(apply(source, replacement)).toBe("  a\n  b\nc");
    expect(replacement.selection).toEqual({ start: 2, end: 7 });
  });

  it("ignores the line after a selection that ends at a line break", () => {
    const source = "a\nb\nc";
    expect(apply(source, indentLines(source, { start: 0, end: 2 }, false))).toBe("  a\nb\nc");
  });

  it("outdents by at most one level", () => {
    const source = "    a\n b\nc";
    const replacement = indentLines(source, { start: 0, end: source.length }, true);
    expect(apply(source, replacement)).toBe("  a\nb\nc");
  });
});

describe("lineBreak", () => {
  it("keeps the indentation of the line", () => {
    const source = "  let x = 1";
    expect(apply(source, lineBreak(source, { start: source.length, end: source.length }))).toBe("  let x = 1\n  ");
  });

  it("adds one level after an opening brace", () => {
    const source = "if (x) {";
    const replacement = lineBreak(source, { start: source.length, end: source.length });
    expect(apply(source, replacement)).toBe("if (x) {\n  ");
    expect(replacement.selection.start).toBe(source.length + 3);
  });

  it("adds one level after an opening brace followed by a comment", () => {
    const source = "if (x) { // check";
    expect(apply(source, lineBreak(source, { start: source.length, end: source.length }))).toBe("if (x) { // check\n  ");
  });
});

describe("closingBrace", () => {
  it("outdents a line holding only whitespace", () => {
    const source = "if (x) {\n    ";
    const replacement = closingBrace(source, { start: source.length, end: source.length });
    expect(replacement).toBeDefined();
    expect(apply(source, replacement!)).toBe("if (x) {\n  }");
  });

  it("does nothing after code or at the line start", () => {
    expect(closingBrace("  x", { start: 3, end: 3 })).toBeUndefined();
    expect(closingBrace("a\n", { start: 2, end: 2 })).toBeUndefined();
  });
});
