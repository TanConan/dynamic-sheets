import { describe, expect, it } from "vitest";

import { markupAt, type MarkupAction } from "@/script/markup";

const textarea = { allowDeclarations: true };

function select(marked: string) {
  const start = marked.indexOf("[");
  const end = marked.indexOf("]") - 1;
  if (start === -1) {
    const caret = marked.indexOf("|");
    return { source: marked.replace("|", ""), selection: { start: caret, end: caret } };
  }
  return { source: marked.replace("[", "").replace("]", ""), selection: { start, end } };
}

function markup(marked: string) {
  const { source, selection } = select(marked);
  return markupAt(source, selection, textarea);
}

function apply(marked: string, action: MarkupAction) {
  const result = markup(marked)?.apply(action);
  return result === undefined
    ? undefined
    : result.source.slice(0, result.selection.start) +
        "[" +
        result.source.slice(result.selection.start, result.selection.end) +
        "]" +
        result.source.slice(result.selection.end);
}

const BOLD: MarkupAction = { kind: "toggle", property: "fontWeight" };
const ITALIC: MarkupAction = { kind: "toggle", property: "fontStyle" };

describe("markup with option maps", () => {
  it("reads its state only from the written options", () => {
    expect(markup('${"A|"; my_tag}')?.state).toMatchObject({ bold: false, tag: false, tagAllowed: true });
    expect(markup('${"A|"; my_tag, style: {fontWeight: "bold"}}')?.state).toMatchObject({ bold: true });
  });

  it("keeps the maps and adds written options after them", () => {
    expect(apply('${"A|"; my_tag}', BOLD)).toBe('${"A[]"; my_tag, style: {fontWeight: "bold"}}');
    expect(apply('${"A|"; style: {fontStyle: "italic"}, my_tag}', BOLD)).toBe('${"A[]"; my_tag, style: {fontStyle: "italic", fontWeight: "bold"}}');
    expect(apply('${"A|"; my_tag, style: {fontWeight: "bold"}}', BOLD)).toBe('${"A[]"; my_tag}');
    expect(apply('${"A|"; my_tag, display: "tag"}', { kind: "tag", key: undefined })).toBe('${"A[]"; my_tag}');
    expect(apply('${"A|"; {display: "tag"}, style: {fontWeight: "bold"}}', { kind: "clear" })).toBe('${"A[]"; {display: "tag"}}');
  });
});

describe("markupAt", () => {
  it("offers nothing for a caret in text or a selection of only spaces", () => {
    expect(markup("Hello |world")).toBeUndefined();
    expect(markup("Hello[ ]world")).toBeUndefined();
  });

  it("wraps selected text in a value with the style", () => {
    expect(apply("Hello [world]!", BOLD)).toBe('Hello [${"world"; style: {fontWeight: "bold"}}]!');
    expect(apply("[a ${b} c]", { kind: "color", property: "color", key: "red" })).toBe(
      '[${"a "; style: {color: #color.red}}${b; style: {color: #color.red}}${" c"; style: {color: #color.red}}]',
    );
  });

  it("keeps escaped tag starts as text inside the string and escapes them again when unwrapping", () => {
    const wrapped = apply("[cost \\${x}]", BOLD);
    expect(wrapped).toBe('[${"cost ${x}"; style: {fontWeight: "bold"}}]');
    expect(apply(wrapped ?? "", BOLD)).toBe("[cost \\${x}]");
  });

  it("toggles a property in the literal style of the tag at the caret", () => {
    expect(apply("${hp|; style: {color: #color.red}}", BOLD)).toBe('${hp[]; style: {color: #color.red, fontWeight: "bold"}}');
    expect(markup('${hp|; style: {fontWeight: "bold"}}')?.state.bold).toBe(true);
    expect(apply('${hp|; style: {fontWeight: "bold"}}', BOLD)).toBe("${hp[]}");
    expect(apply("@{hp = 3|; max: 10}", ITALIC)).toBe('@{hp = 3[]; max: 10, style: {fontStyle: "italic"}}');
  });

  it("is active only when every part has the property, and then removes it from all", () => {
    const mixed = '[${"a"; style: {fontWeight: "bold"}} b]';
    expect(markup(mixed)?.state.bold).toBe(false);
    expect(apply(mixed, BOLD)).toBe('[${"a"; style: {fontWeight: "bold"}}${" b"; style: {fontWeight: "bold"}}]');
    expect(apply('[${"a"; style: {fontWeight: "bold"}}${" b"; style: {fontWeight: "bold"}}]', BOLD)).toBe("[a b]");
  });

  it("reports the color shared by every part", () => {
    expect(markup("[${a; style: {color: #color.red}}${b; style: {color: #color.red}}]")?.state.color).toBe("red");
    expect(markup("[${a; style: {color: #color.red}}${b}]")?.state.color).toBeUndefined();
    expect(apply("${a|; style: {color: #color.red}}", { kind: "color", property: "color", key: undefined })).toBe("${a[]}");
  });

  it("shows a value as a tag with a background color and removes the tag again", () => {
    expect(apply("[Elf]", { kind: "tag", key: "blue" })).toBe('[${"Elf"; display: "tag", style: {background: #color.blue}}]');
    const tagged = '${race|; display: "tag", style: {background: #color.blue}}';
    expect(markup(tagged)?.state).toMatchObject({ tag: true, background: "blue" });
    expect(apply(tagged, { kind: "tag", key: undefined })).toBe("${race[]}");
    expect(apply('${race|; display: "tag", tooltip: "Elf"}', { kind: "tag", key: undefined })).toBe("${race[]}");
    expect(apply('${race|; display: "tag", tooltip: "Elf"}', { kind: "clear" })).toBe("${race[]}");
    expect(apply("${race|; style: {background: #color.blue}}", { kind: "tag", key: undefined })).toBe("${race[]; style: {background: #color.blue}}");
  });

  it("allows no tag for controls", () => {
    expect(markup("@{done = true|}")?.state.tagAllowed).toBe(false);
    expect(markup("@{true;|}")?.state.tagAllowed).toBe(false);
    expect(markup("@{total = a + b|}")?.state.tagAllowed).toBe(true);
  });

  it("clears the style and the tag and unwraps plain text", () => {
    expect(apply('[x ${"a"; style: {fontWeight: "bold"}} ${hp; display: "tag", style: {color: #color.red}}]', { kind: "clear" })).toBe("[x a ${hp}]");
    expect(apply('@{hp = 3|; max: 10, style: {fontWeight: "bold"}}', { kind: "clear" })).toBe("@{hp = 3[]; max: 10}");
    expect(apply('@{done = true|; style: {fontWeight: "bold"}}', { kind: "clear" })).toBe("@{done = true[];}");
    expect(apply('@{true|; style: {fontWeight: "bold"}}', { kind: "clear" })).toBe("@{true[];}");
    expect(apply('@{total = a + b|; style: {fontWeight: "bold"}}', { kind: "clear" })).toBe("@{total = a + b[];}");
  });

  it("is blocked by a computed style or an invalid tag", () => {
    expect(markup("${hp|; style: theme}")?.state.blocked).toBe("computedStyle");
    expect(markup("[a ${b +}]")?.state.blocked).toBe("invalidTag");
  });
});
