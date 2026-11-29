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
    expect(at("@|", { typed: "@" })?.items.slice(1)).toEqual([
      { kind: "checkbox", label: "@{… = true}", insert: "@{ = true}", caret: 2 },
      { kind: "number", label: "@{… = 0; min: 0, max: 10}", insert: "@{ = 0; min: 0, max: 10}", caret: 2 },
      { kind: "select", label: '@{… = "a"; a, b}', insert: '@{ = "a"; a, b}', caret: 2 },
    ]);
    expect(labels(at("|", { explicit: true }))?.slice(0, 5)).toEqual(["${…}", "@{…}", "@{… = true}", "@{… = 0; min: 0, max: 10}", '@{… = "a"; a, b}']);
    expect(labels(at("|", { explicit: true, allowDeclarations: false }))?.slice(0, 2)).toEqual(["${…}", "quantity"]);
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
    expect(labels(completion)?.slice(0, 6)).toEqual(["${…}", "@{…}", "@{… = true}", "@{… = 0; min: 0, max: 10}", '@{… = "a"; a, b}', "quantity"]);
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

  it("lists the unused number options after the semicolon", () => {
    expect(at("@{amount = 3;|}", { typed: ";" })).toMatchObject({
      from: 13,
      to: 13,
      items: [
        { kind: "numberOption", label: "min", insert: "min: ", caret: 5 },
        { kind: "numberOption", label: "max" },
        { kind: "numberOption", label: "step" },
        { kind: "numberOption", label: "buttons", insert: "buttons", caret: 7 },
      ],
    });
    expect(labels(at("@{amount = -3; min: 0, |}", { typed: " " }))).toEqual(["max", "step", "buttons"]);
    expect(labels(at("@{amount = 3; min: 0, bu|}", { typed: "u" }))).toEqual(["buttons"]);
    expect(at("@{amount = 3; buttons |}", { typed: " " })).toBeUndefined();
    expect(at('@{size = "a"; |}', { typed: " " })).toBeUndefined();
    expect(at("@{gift = true;|}", { typed: ";" })).toMatchObject({
      items: [
        { kind: "checkboxOption", label: "circle", insert: "circle", caret: 6 },
        { kind: "checkboxOption", label: "checkmark", insert: "checkmark: false", caret: 16 },
      ],
    });
    expect(labels(at("@{gift = false; circle, |}", { typed: " " }))).toEqual(["checkmark"]);
    expect(at("@{amount = other; |}", { typed: " " })).toBeUndefined();
  });

  it("suggests expressions for option values", () => {
    expect(labels(at("@{amount = 3; max: qu|}", { typed: "u" }))).toEqual(["quantity"]);
    expect(labels(at('@{size = "a"; a: "A" + qu|}', { typed: "u" }))).toEqual(["quantity"]);
    expect(labels(at("@{amount = 3; max: max(1, qu|)}", { typed: "u" }))).toEqual(["quantity"]);
  });

  it("offers the option list right after a fixed value on request", () => {
    expect(at("@{amount = 3|}", { explicit: true })).toEqual({ from: 12, to: 12, items: [{ kind: "optionList", label: "; …", insert: "; ", caret: 2 }] });
    expect(at("@{gift = true|}", { explicit: true })).toMatchObject({ items: [{ kind: "optionList" }] });
    expect(labels(at('@{size = "m" |}', { explicit: true }))).toEqual(["; …"]);
    expect(labels(at("@{amount = qu|}", { explicit: true }))).toContain("quantity");
  });

  it("offers the keys of a selection inside its own value", () => {
    expect(labels(at('@{size = "|"; small, medium: "M"}', { explicit: true }))).toEqual(["small", "medium"]);
    expect(labels(at('@{size = "me|"; small, medium: "M"}', { typed: "e" }))).toEqual(["medium"]);
  });

  it("treats the whole field as expression in expression mode", () => {
    expect(labels(at("unit|", { mode: "expression", typed: "t" }))).toEqual(["unit_price"]);
    expect(labels(at("${unit|}", { mode: "expression", typed: "t" }))).toEqual(["unit_price"]);
    expect(at("|", { mode: "expression", typed: "$" })).toBeUndefined();
  });
});
