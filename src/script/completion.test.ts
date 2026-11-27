import { describe, expect, it } from "vitest";

import { complete, type CompletionRequest, type CompletionVariable } from "@/script/completion";

const variables: CompletionVariable[] = [
  { name: "quantity", detail: "2", options: [] },
  { name: "unit_price", detail: "25", options: [] },
  { name: "shipping", detail: "standard", options: ["standard", "express"] },
];

function at(sourceWithCaret: string, overrides: Partial<CompletionRequest> = {}) {
  const caret = sourceWithCaret.indexOf("|");
  const source = sourceWithCaret.replace("|", "");
  return complete({ source, caret, mode: "template", allowDeclarations: true, explicit: false, ...overrides }, variables);
}

const labels = (completion: ReturnType<typeof complete>) => completion?.items.map((item) => item.label);

describe("complete", () => {
  it("offers the braces right after typing $ or @", () => {
    expect(at("Total: $|", { typed: "$" })).toEqual({ from: 7, to: 8, items: [{ kind: "expression", label: "${…}", insert: "${}", caret: 2 }] });
    expect(at("@|", { typed: "@" })?.items[0]).toMatchObject({ kind: "declaration", insert: "@{}" });
    expect(at("mail@|", { typed: "@", allowDeclarations: false })).toBeUndefined();
    expect(at("\\$|", { typed: "$" })).toBeUndefined();
  });

  it("suggests names while typing inside an expression, best matches first", () => {
    const completion = at("${q|}", { typed: "q" });
    expect(completion).toMatchObject({ from: 2, to: 3 });
    expect(labels(completion)).toEqual(["quantity"]);
    expect(labels(at("${pri|}", { typed: "i" }))).toEqual(["unit_price"]);
    expect(labels(at("${a|}", { typed: "a" }))).toEqual(["abs", "quantity", "max", "false"]);
  });

  it("stays closed without a reason in automatic mode", () => {
    expect(at("${quantity |}", { typed: " " })).toBeUndefined();
    expect(at("${quantity|}", { typed: "y" })).toBeUndefined();
    expect(at("plain text|", { typed: "t" })).toBeUndefined();
  });

  it("lists everything on explicit request and replaces the whole word", () => {
    const completion = at("${|}", { explicit: true });
    expect(labels(completion)?.slice(0, 4)).toEqual(["quantity", "unit_price", "shipping", "floor"]);
    expect(labels(completion)).toContain("true");
    expect(at("${quan|tity}", { explicit: true })).toMatchObject({ from: 2, to: 10 });
  });

  it("inserts functions with the caret between the parentheses", () => {
    expect(at("${flo|}", { typed: "o" })?.items[0]).toEqual({ kind: "function", label: "floor", detail: "floor(x)", insert: "floor()", caret: 6 });
  });

  it("wraps variables in braces when requested in plain text", () => {
    const completion = at("Price: |", { explicit: true });
    expect(labels(completion)?.slice(0, 3)).toEqual(["${…}", "@{…}", "quantity"]);
    const word = at("Price: unit|", { explicit: true });
    expect(word).toMatchObject({ from: 7, to: 11, items: [{ label: "unit_price", insert: "${unit_price}", caret: 13 }] });
  });

  it("offers option keys after comparing a choice", () => {
    expect(labels(at("${shipping == |}", { typed: " " }))).toEqual(['"standard"', '"express"']);
    expect(at('${shipping == "ex|"}', { typed: "x" })).toEqual({
      from: 15,
      to: 17,
      items: [{ kind: "option", label: "express", insert: "express", caret: 8 }],
    });
    expect(at('${shipping != "|', { typed: '"' })?.items.map((item) => item.insert)).toEqual(['standard"', 'express"']);
    expect(at('${quantity == "|', { typed: '"' })).toBeUndefined();
  });

  it("does not suggest names for the declared name, only for its value", () => {
    expect(at("@{qu|}", { explicit: true })).toBeUndefined();
    expect(labels(at("@{total = qu|}", { typed: "u" }))).toEqual(["quantity"]);
  });

  it("treats the whole field as expression in expression mode", () => {
    expect(labels(at("unit|", { mode: "expression", typed: "t" }))).toEqual(["unit_price"]);
    expect(labels(at("${unit|}", { mode: "expression", typed: "t" }))).toEqual(["unit_price"]);
    expect(at("|", { mode: "expression", typed: "$" })).toBeUndefined();
  });
});
