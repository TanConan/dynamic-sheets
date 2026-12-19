import { describe, expect, it } from "vitest";

import { blockKeyEdit, markupAt, wrapperRanges, type BlockKey, type MarkupAction, type MarkupOptions } from "@/script/markup";

const BLOCK_STYLES = new Set(["h1", "h2", "quote", "bullet1", "bullet2", "bullet3", "number1", "number2", "number3"]);
const textarea: MarkupOptions = { allowDeclarations: true, blocks: true, blockStyles: BLOCK_STYLES };
const inline: MarkupOptions = { allowDeclarations: false, blocks: false, blockStyles: BLOCK_STYLES };

function select(marked: string) {
  const start = marked.indexOf("[");
  const end = marked.indexOf("]") - 1;
  if (start === -1) {
    const caret = marked.indexOf("|");
    return { source: marked.replace("|", ""), selection: { start: caret, end: caret } };
  }
  return { source: marked.replace("[", "").replace("]", ""), selection: { start, end } };
}

function markup(marked: string, options = textarea) {
  const { source, selection } = select(marked);
  return markupAt(source, selection, options);
}

function apply(marked: string, action: MarkupAction, options = textarea) {
  const result = markup(marked, options)?.apply(action);
  if (result === undefined) {
    return undefined;
  }
  const { source, selection } = result;
  if (selection.start === selection.end) {
    return `${source.slice(0, selection.start)}|${source.slice(selection.start)}`;
  }
  return `${source.slice(0, selection.start)}[${source.slice(selection.start, selection.end)}]${source.slice(selection.end)}`;
}

const BOLD: MarkupAction = { kind: "style", key: "bold" };
const ITALIC: MarkupAction = { kind: "style", key: "italic" };

describe("markupAt for spans", () => {
  it("offers nothing in an inline-only field for a caret in text or a selection of only spaces", () => {
    expect(markup("Hello |world", inline)).toBeUndefined();
    expect(markup("Hello[ ]world", inline)).toBeUndefined();
    expect(markup("Hello |world")?.state).toMatchObject({ span: false, lines: true });
  });

  it("wraps the selection, code included, into one template string with a style reference", () => {
    expect(apply("Hello [world]!", BOLD)).toBe('Hello [${"world"; style: #style.bold}]!');
    expect(apply("[HP ${hp}]", BOLD)).toBe('[${"HP ${hp}"; style: #style.bold}]');
    expect(apply('[say "hi" \\${x}]', ITALIC)).toBe('[${"say \\"hi\\" \\${x}"; style: #style.italic}]');
    expect(apply("[a ${b} c]", { kind: "color", property: "color", key: "red" })).toBe('[${"a ${b} c"; style: {color: #color.red}}]');
  });

  it("grows the selection to whole values", () => {
    expect(apply("a [b ${h]p} c", BOLD)).toBe('a [${"b ${hp}"; style: #style.bold}] c');
  });

  it("styles a selection that is exactly one value in that value", () => {
    expect(apply("[${hp}]", BOLD)).toBe("[${hp; style: #style.bold}]");
    expect(apply("[${hp; style: #style.bold}]", BOLD)).toBe("[${hp}]");
    expect(markup("[${hp; style: #style.bold + {color: #color.red}}]")?.state).toMatchObject({ references: new Set(["bold"]), color: "red" });
  });

  it("toggles the style of the value around the caret, in its code or in its string", () => {
    expect(apply("${hp|; style: {color: #color.red}}", BOLD)).toBe("${hp|; style: #style.bold + {color: #color.red}}");
    expect(apply('${"Fi|rst"; style: #style.number1}', BOLD)).toBe('${"Fi|rst"; style: #style.number1 + #style.bold}');
    expect(apply("@{hp = 3|; max: 10}", ITALIC)).toBe("@{hp = 3|; max: 10, style: #style.italic}");
  });

  it("unwraps a string when its last style is removed, keeping the caret in the text", () => {
    expect(apply('${"Fi|rst"; style: #style.bold}', BOLD)).toBe("Fi|rst");
    expect(apply('${"cost \\${x} \\"q\\"|"; style: #style.bold}', BOLD)).toBe('cost \\${x} "q"|');
    expect(apply('${"HP ${h|p}"; style: #style.bold}', BOLD)).toBe('${"HP ${h|p; style: #style.bold}"; style: #style.bold}');
    expect(apply('${"H|P ${hp}"; style: #style.bold}', BOLD)).toBe("H|P ${hp}");
  });

  it("wraps a part of a string inside that string", () => {
    expect(apply('${"First [item]"; style: #style.number1}', BOLD)).toBe('${"First [${"item"; style: #style.bold}]"; style: #style.number1}');
    expect(apply('${"[First item]"; style: #style.number1}', BOLD)).toBe('[${"First item"; style: #style.number1 + #style.bold}]');
  });

  it("keeps the maps and adds written options after them", () => {
    expect(apply('${"A|"; my_tag}', BOLD)).toBe('${"A|"; my_tag, style: #style.bold}');
    expect(apply('${"A|"; my_tag, display: "tag"}', { kind: "tag", key: undefined })).toBe('${"A|"; my_tag}');
    expect(apply('${"A|"; {display: "tag"}, style: #style.bold}', { kind: "clear" })).toBe('${"A|"; {display: "tag"}}');
  });

  it("ignores literal properties written by hand", () => {
    expect(markup('${hp|; style: {fontWeight: "bold"}}')?.state.references.has("bold")).toBe(false);
    expect(apply('${hp|; style: {fontWeight: "bold"}}', BOLD)).toBe('${hp|; style: #style.bold + {fontWeight: "bold"}}');
  });

  it("reports the color and the tag of the value", () => {
    expect(apply("${a|; style: {color: #color.red}}", { kind: "color", property: "color", key: undefined })).toBe("${a|}");
    expect(apply("[Elf]", { kind: "tag", key: "blue" })).toBe('[${"Elf"; display: "tag", style: {background: #color.blue}}]');
    const tagged = '${race|; display: "tag", style: {background: #color.blue}}';
    expect(markup(tagged)?.state).toMatchObject({ tag: true, background: "blue" });
    expect(apply(tagged, { kind: "tag", key: undefined })).toBe("${race|}");
    expect(apply('${race|; display: "tag", tooltip: "Elf"}', { kind: "clear" })).toBe("${race|}");
  });

  it("allows no tag for controls", () => {
    expect(markup("@{done = true|}")?.state.tagAllowed).toBe(false);
    expect(markup("@{total = a + b|}")?.state.tagAllowed).toBe(true);
  });

  it("clears the style and the tag of every value in the selection and unwraps strings", () => {
    expect(apply('[x ${"a"; style: #style.bold} ${hp; display: "tag", style: {color: #color.red}}]', { kind: "clear" })).toBe("[x a ${hp}]");
    expect(apply("@{hp = 3|; max: 10, style: #style.bold}", { kind: "clear" })).toBe("@{hp = 3|; max: 10}");
    expect(apply("@{done = true|; style: #style.bold}", { kind: "clear" })).toBe("@{done = true|;}");
  });

  it("is blocked by a computed style or an invalid tag", () => {
    expect(markup("${hp|; style: theme}")?.state.blocked).toBe("computedStyle");
    expect(markup("[a ${b +}]")?.state.blocked).toBe("invalidTag");
  });
});

describe("markupAt for lines", () => {
  it("wraps a plain line in a block style and replaces it on a value line", () => {
    expect(apply("Intro\nTi|tle\nend", { kind: "lineStyle", key: "h1" })).toBe('Intro\n${"Ti|tle"; style: #style.h1}\nend');
    expect(apply('${"Ti|tle"; style: #style.h1}', { kind: "lineStyle", key: "h2" })).toBe('${"Ti|tle"; style: #style.h2}');
    expect(apply('${"Ti|tle"; style: #style.h1 + #style.bold}', { kind: "lineStyle", key: undefined })).toBe('${"Ti|tle"; style: #style.bold}');
    expect(apply('${"Ti|tle"; style: #style.h1}', { kind: "lineStyle", key: undefined })).toBe("Ti|tle");
    expect(markup('${"Ti|tle"; style: #style.h1}')?.state.lineReferences).toEqual(new Set(["h1"]));
  });

  it("acts on every line the selection touches", () => {
    expect(apply("[one\ntwo]", { kind: "list", list: "bullet" })).toBe('[${"one"; style: #style.bullet1}\n${"two"; style: #style.bullet1}]');
    expect(apply('${"one"; style: #style.bullet1}\n${"t|wo"; style: #style.bullet1}', { kind: "list", list: "bullet" })).toBe(
      '${"one"; style: #style.bullet1}\nt|wo',
    );
  });

  it("switches between bullets and numbers at the same level and indents list items", () => {
    expect(apply('${"o|ne"; style: #style.bullet2}', { kind: "list", list: "number" })).toBe('${"o|ne"; style: #style.number2}');
    expect(apply('${"o|ne"; style: #style.number1}', { kind: "indent", step: 1 })).toBe('${"o|ne"; style: #style.number2}');
    expect(apply('${"o|ne"; style: #style.number3}', { kind: "indent", step: 1 })).toBe('${"o|ne"; style: #style.number3}');
    expect(apply('${"o|ne"; style: #style.bullet2}', { kind: "indent", step: -1 })).toBe('${"o|ne"; style: #style.bullet1}');
    expect(apply("plain|", { kind: "indent", step: 1 })).toBe("plain|");
  });

  it("starts a block on an empty line", () => {
    expect(apply("a\n|", { kind: "list", list: "number" })).toBe('a\n${"|"; style: #style.number1}');
  });

  it("uses the lines inside a block whose string has several lines", () => {
    expect(apply('${"Quote\nit|em"; style: #style.quote}', { kind: "list", list: "bullet" })).toBe(
      '${"Quote\n${"it|em"; style: #style.bullet1}"; style: #style.quote}',
    );
  });

  it("toggles any style on lines and inserts text at the caret", () => {
    expect(apply("Ti|tle", { kind: "lineToggle", key: "quote" })).toBe('${"Ti|tle"; style: #style.quote}');
    expect(apply("a|", { kind: "insert", text: '${""; style: #style.separator}' })).toBe('a${""; style: #style.separator}|');
  });

  it("puts inserted blocks on a line of their own", () => {
    expect(apply("a|b", { kind: "insert", text: "${#table.spells}", block: true })).toBe("a\n${#table.spells}\n|b");
    expect(apply("a\n|", { kind: "insert", text: "${#table.spells}", block: true })).toBe("a\n${#table.spells}|");
    expect(apply("|\nb", { kind: "insert", text: "${#table.spells}", block: true })).toBe("${#table.spells}|\nb");
  });
});

describe("blockKeyEdit", () => {
  function key(marked: string, pressed: BlockKey) {
    const { source, selection } = select(marked);
    const result = blockKeyEdit(source, selection, pressed, textarea);
    return result === undefined ? undefined : `${result.source.slice(0, result.selection.start)}|${result.source.slice(result.selection.start)}`;
  }

  it("starts the next block with the same style on Enter and ends the list on an empty one", () => {
    expect(key('${"One| two"; style: #style.bullet1}', "enter")).toBe('${"One"; style: #style.bullet1}\n${"| two"; style: #style.bullet1}');
    expect(key('a\n${"|"; style: #style.bullet1}', "enter")).toBe("a\n|");
    expect(key("plain| text", "enter")).toBeUndefined();
    expect(key('${"a ${h|p}"; style: #style.bold}', "enter")).toBeUndefined();
  });

  it("breaks the line inside the block on Shift+Enter", () => {
    expect(key('${"One| two"; style: #style.bullet1}', "lineBreak")).toBe('${"One\n| two"; style: #style.bullet1}');
  });

  it("removes the block style on Backspace at its start, else joins with the line before", () => {
    expect(key('a\n${"|One"; style: #style.h1 + #style.bold}', "backspace")).toBe('a\n${"|One"; style: #style.bold}');
    expect(key('a\n${"|One"; style: #style.h1}', "backspace")).toBe("a\n|One");
    expect(key('a\n${"|One"; style: #style.bold}', "backspace")).toBe('a${"|One"; style: #style.bold}');
    expect(key('${"say \\"|"; style: #style.bold}', "backspace")).toBe('${"say |"; style: #style.bold}');
    expect(key('${"On|e"; style: #style.bold}', "backspace")).toBeUndefined();
  });

  it("joins the next line on Delete at the end and deletes whole escapes", () => {
    expect(key('${"One|"; style: #style.bold}\nb', "delete")).toBe('${"One|"; style: #style.bold}b');
    expect(key('${"|\\"x"; style: #style.bold}', "delete")).toBe('${"|x"; style: #style.bold}');
  });

  it("indents and outdents list items only", () => {
    expect(key('${"One|"; style: #style.bullet1}', "indent")).toBe('${"One|"; style: #style.bullet2}');
    expect(key('${"One|"; style: #style.h1}', "indent")).toBeUndefined();
  });

  it("finds the string values of the field with their hidden escapes and code", () => {
    const source = 'x ${"a \\"${b}\\" c"; style: #style.bold} ${hp}';
    expect(wrapperRanges(source, textarea)).toEqual([{ from: 2, to: 39, contentFrom: 5, contentTo: 17, code: [{ start: 9, end: 13 }], escapes: [7, 13] }]);
  });
});
