import { describe, expect, it } from "vitest";

import { layoutFlow, type FlowItem, type FlowNode, type ListMarker } from "@/script/flow";
import type { ValueStyle } from "@/script/style";
import { referenceValue } from "@/script/values";

type Node = FlowNode<string>;

const text = (value: string, start?: number): Node => ({
  kind: "text",
  text: value,
  ...(start === undefined ? {} : { source: { start, end: start + value.length } }),
});
const span = (meta: string, style: ValueStyle | undefined, ...children: Node[]): Node => ({
  kind: "span",
  meta,
  ...(style === undefined ? {} : { style }),
  children,
});
const block = (meta: string, style: ValueStyle, ...children: Node[]) => span(meta, { block: true, ...style }, ...children);
const item = (meta: string, marker: string, indent: number, extra: ValueStyle = {}) => [block(meta, { marker, indent, ...extra }, text(meta)), text("\n")];

function outline(items: readonly FlowItem<string>[]): unknown[] {
  return items.map((entry) => {
    switch (entry.kind) {
      case "line":
        return entry.content.map(plain).join("");
      case "block":
        return { block: entry.meta, children: outline(entry.children) };
      case "list":
        return { [entry.ordered ? "ol" : "ul"]: entry.items.map((listItem) => `${markerText(listItem.marker)} ${listItem.meta}`) };
      case "embed":
        return { embed: entry.meta, style: entry.style };
    }
  });
}

function markerText(marker: ListMarker) {
  return marker.kind === "text" ? marker.text : `#${marker.key}`;
}

function plain(node: Node): string {
  return node.kind === "text" ? node.text : node.kind === "leaf" ? `<${node.meta}>` : `[${node.children.map(plain).join("")}]`;
}

describe("layoutFlow", () => {
  it("keeps text without blocks as one line", () => {
    expect(outline(layoutFlow([text("a\nb"), span("bold", { fontWeight: "bold" }, text("c"))]))).toEqual(["a\nb[c]"]);
  });

  it("breaks around a block and gives it the newline right after it", () => {
    const flow = layoutFlow([text("intro\n", 0), block("h1", {}, text("Title")), text("\nbody\n\nend", 20)]);
    expect(outline(flow)).toEqual(["intro\n", { block: "h1", children: ["Title"] }, "body\n\nend"]);
    expect(flow[2]).toMatchObject({ content: [{ source: { start: 21, end: 30 } }] });
  });

  it("keeps an empty line between blocks and drops nothing written", () => {
    expect(outline(layoutFlow([block("a", {}), text("\n\n"), block("b", {}), block("c", {})]))).toEqual([
      { block: "a", children: [] },
      "\n",
      { block: "b", children: [] },
      { block: "c", children: [] },
    ]);
  });

  it("nests a block inside a block and splits a span around a block", () => {
    const flow = layoutFlow([
      block("quote", {}, text("said "), block("inner", {}, text("x"))),
      span("small", { fontSize: 8, padding: 3 }, text("before"), block("h2", { fontWeight: "bold" }, text("T")), text("\nafter")),
    ]);
    expect(outline(flow)).toEqual([
      { block: "quote", children: ["said ", { block: "inner", children: ["x"] }] },
      "[before]",
      { block: "h2", children: ["T"] },
      "[after]",
    ]);
    expect(flow[2]).toMatchObject({ style: { fontSize: 8, fontWeight: "bold", block: true } });
    expect(flow[2]).not.toMatchObject({ style: { padding: 3 } });
  });

  it("groups list items and counts runs of the same counter and indent", () => {
    const flow = layoutFlow([
      ...item("one", "1", 1),
      ...item("two", "1", 1),
      ...item("sub a", "a", 2),
      ...item("sub b", "a", 2),
      ...item("three", "1", 1),
      ...item("sub again", "a", 2),
      ...item("dot", "•", 1),
      ...item("restart", "1", 1, { markerStart: 5 }),
      text("\n"),
      ...item("after line", "1", 1),
      ...item("icon", "", 1, { marker: referenceValue("icon", "star") }),
    ]);
    expect(outline(flow)).toEqual([
      { ol: ["1. one", "2. two", "a. sub a", "b. sub b", "3. three", "a. sub again", "• dot", "5. restart"] },
      "\n",
      { ol: ["1. after line", "#star icon"] },
    ]);
  });

  it("restarts the counting after a block that is no list item at the same level", () => {
    const flow = layoutFlow([...item("one", "1", 1), ...item("deep", "1", 3), block("note", { indent: 2 }), ...item("deeper", "1", 3), ...item("two", "1", 1)]);
    expect(outline(flow)).toEqual([{ ol: ["1. one", "1. deep"] }, { block: "note", children: [] }, { ol: ["1. deeper", "2. two"] }]);
  });

  it("breaks around an embedded block leaf, inside a block too, and keeps the text style of its span", () => {
    const table: Node = { kind: "leaf", meta: "table", block: true };
    expect(outline(layoutFlow([text("Spells: "), table, text("\nAfter")]))).toEqual(["Spells: ", { embed: "table", style: {} }, "After"]);
    expect(outline(layoutFlow([span("bold", { fontWeight: "bold" }, text("A"), table)]))).toEqual(["[A]", { embed: "table", style: { fontWeight: "bold" } }]);
    expect(outline(layoutFlow([block("quote", { indent: 1 }, table)]))).toEqual([{ block: "quote", children: [{ embed: "table", style: {} }] }]);
  });

  it("makes a list of glyph markers unordered", () => {
    expect(outline(layoutFlow([...item("a", "•", 1), ...item("b", "◦", 2)]))).toEqual([{ ul: ["• a", "◦ b"] }]);
  });
});
