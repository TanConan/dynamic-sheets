import { describe, expect, it } from "vitest";

import { complete, type CompletionRequest, type CompletionResources, type CompletionVariable } from "@/script/completion";
import type { Value } from "@/script/values";

const variables: CompletionVariable[] = [
  { name: "quantity", detail: "2", options: [] },
  { name: "unit_price", detail: "25", options: [] },
  { name: "shipping", detail: "standard", options: ["standard", "express"] },
  {
    name: "sizes",
    detail: "{…}",
    options: [],
    value: new Map<string, Value>([
      ["small", "S"],
      ["large", new Map([["fee", 2]])],
      ["two words", 1],
    ]),
  },
  { name: "size", detail: "small", options: ["small", "large"] },
];

const resources: CompletionResources = {
  image: [{ key: "portrait" }],
  color: [
    { key: "red", preview: { kind: "color", color: "#ef4444" } },
    { key: "blue", preview: { kind: "color", color: "#3b82f6" } },
  ],
  icon: [
    { key: "my_icon", preview: { kind: "icon", image: "url(my)" } },
    { key: "heart", preview: { kind: "icon", image: "url(heart)" } },
  ],
  tables: [
    {
      key: "slots",
      columns: [
        { key: "level", label: "" },
        { key: "slots_2", label: "2nd" },
      ],
    },
  ],
  styles: [{ key: "heading" }, { key: "framed" }],
};

function at(sourceWithCaret: string, overrides: Partial<CompletionRequest> = {}) {
  const caret = sourceWithCaret.indexOf("|");
  const source = sourceWithCaret.replace("|", "");
  return complete({ source, caret, mode: "template", allowDeclarations: true, explicit: false, ...overrides }, () => variables, resources);
}

const labels = (completion: ReturnType<typeof complete>) => completion?.items.map((item) => item.label);

describe("complete", () => {
  it("offers the braces right after typing $ or @", () => {
    expect(at("Total: $|", { typed: "$" })).toEqual({ from: 7, to: 8, items: [{ kind: "expression", label: "${…}", insert: "${}", caret: 2, reopen: true }] });
    expect(at("@|", { typed: "@" })?.items[0]).toEqual({ kind: "declaration", label: "@{…}", insert: "@{}", caret: 2 });
    expect(at("@|", { typed: "@" })?.items.slice(1)).toEqual([
      { kind: "checkbox", label: "@{true;}", insert: "@{true;}", caret: 6 },
      { kind: "namedCheckbox", label: "@{… = true;}", insert: "@{ = true;}", caret: 2 },
      { kind: "number", label: "@{0; min: 0, max: 10}", insert: "@{0; min: 0, max: 10}", caret: 3 },
      { kind: "namedNumber", label: "@{… = 0; min: 0, max: 10}", insert: "@{ = 0; min: 0, max: 10}", caret: 2 },
      { kind: "choice", label: '@{"a"; options: {a, b}}', insert: '@{"a"; options: {a, b}}', caret: 4 },
      { kind: "namedChoice", label: '@{… = "a"; options: {a, b}}', insert: '@{ = "a"; options: {a, b}}', caret: 2 },
    ]);
    expect(labels(at("|", { explicit: true }))?.slice(0, 9)).toEqual([
      "${…}",
      "${#icon.…}",
      "@{…}",
      "@{true;}",
      "@{… = true;}",
      "@{0; min: 0, max: 10}",
      "@{… = 0; min: 0, max: 10}",
      '@{"a"; options: {a, b}}',
      '@{… = "a"; options: {a, b}}',
    ]);
    expect(labels(at("|", { explicit: true, allowDeclarations: false }))?.slice(0, 3)).toEqual(["${…}", "${#icon.…}", "quantity"]);
    expect(at("mail@|", { typed: "@", allowDeclarations: false })).toBeUndefined();
    expect(at("\\$|", { typed: "$" })).toBeUndefined();
  });

  it("suggests names while typing inside an expression, best matches first", () => {
    const completion = at("${q|}", { typed: "q" });
    expect(completion).toMatchObject({ from: 2, to: 3 });
    expect(labels(completion)).toEqual(["quantity"]);
    expect(labels(at("${pri|}", { typed: "i" }))).toEqual(["unit_price"]);
    expect(labels(at("${a|}", { typed: "a" }))).toEqual(["abs", "quantity", "max", "false"]);
    expect(labels(at("${si|}", { typed: "i" }))).toEqual(["sizes", "size"]);
  });

  it("stays closed without a reason in automatic mode", () => {
    expect(at("${quantity |}", { typed: " " })).toBeUndefined();
    expect(at("${quantity|}", { typed: "y" })).toBeUndefined();
    expect(at("plain text|", { typed: "t" })).toBeUndefined();
  });

  it("lists everything on explicit request and replaces the whole word", () => {
    const completion = at("${|}", { explicit: true });
    expect(labels(completion)?.slice(0, 6)).toEqual(["quantity", "unit_price", "shipping", "sizes", "size", "floor"]);
    expect(labels(completion)).toContain("true");
    expect(at("${quan|tity}", { explicit: true })).toMatchObject({ from: 2, to: 10 });
  });

  it("inserts functions with the caret between the parentheses", () => {
    expect(at("${flo|}", { typed: "o" })?.items[0]).toEqual({ kind: "function", label: "floor", detail: "floor(x)", insert: "floor()", caret: 6 });
  });

  it("offers an icon in plain text that reopens the list with the icons", () => {
    const completion = at("Heal |", { explicit: true });
    expect(completion?.items[1]).toEqual({ kind: "icon", label: "${#icon.…}", insert: "${#icon.}", caret: 8, reopen: true });
    expect(labels(at("Heal ${#icon.|}", { explicit: true }))).toEqual(["my_icon", "heart"]);
  });

  it("wraps variables in braces when requested in plain text", () => {
    const completion = at("Price: |", { explicit: true });
    expect(labels(completion)?.slice(0, 10)).toEqual([
      "${…}",
      "${#icon.…}",
      "@{…}",
      "@{true;}",
      "@{… = true;}",
      "@{0; min: 0, max: 10}",
      "@{… = 0; min: 0, max: 10}",
      '@{"a"; options: {a, b}}',
      '@{… = "a"; options: {a, b}}',
      "quantity",
    ]);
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
        { kind: "numberOption", label: "display", insert: "display: ", caret: 9, reopen: true },
        { kind: "numberOption", label: "min", insert: "min: ", caret: 5 },
        { kind: "numberOption", label: "max" },
        { kind: "numberOption", label: "step" },
        { kind: "numberOption", label: "buttons", insert: "buttons", caret: 7 },
        { kind: "numberOption", label: "decimals", insert: "decimals: ", caret: 10 },
        { kind: "numberOption", label: "sign", insert: "sign", caret: 4 },
        { kind: "numberOption", label: "grouping" },
        { kind: "numberOption", label: "unit" },
        { kind: "numberOption", label: "style" },
        { kind: "numberOption", label: "enabled" },
        { kind: "variable", label: "sizes", insert: "sizes", caret: 5 },
      ],
    });
    expect(labels(at("@{amount = -3; min: 0, |}", { typed: " " }))).toEqual([
      "display",
      "max",
      "step",
      "buttons",
      "decimals",
      "sign",
      "grouping",
      "unit",
      "style",
      "enabled",
      "sizes",
    ]);
    expect(labels(at("@{amount = 3; min: 0, bu|}", { typed: "u" }))).toEqual(["buttons"]);
    expect(at("@{amount = 3; buttons |}", { typed: " " })).toBeUndefined();
    expect(at("@{gift = true;|}", { typed: ";" })).toMatchObject({
      items: [
        { kind: "checkboxOption", label: "display", insert: "display: ", caret: 9, reopen: true },
        { kind: "checkboxOption", label: "style", insert: "style: {}", caret: 8, reopen: true },
        { kind: "checkboxOption", label: "enabled" },
        { kind: "variable", label: "sizes" },
      ],
    });
    expect(labels(at('@{gift = false; display: "circle", |}', { typed: " " }))).toEqual(["style", "enabled", "sizes"]);
    expect(at('@{size = "a"; |}', { typed: " " })).toMatchObject({
      items: [
        { kind: "choiceOption", label: "display", insert: "display: ", reopen: true },
        { kind: "choiceOption", label: "options", insert: "options: {}", caret: 10 },
        { kind: "choiceOption", label: "style" },
        { kind: "choiceOption", label: "enabled" },
        { kind: "variable", label: "sizes" },
      ],
    });
    expect(labels(at("@{amount = other; |}", { typed: " " }))).toEqual(["display", "style", "sizes"]);
  });

  it("offers variables holding a map as option maps", () => {
    expect(at("${hp; si|}", { typed: "i" })).toMatchObject({ from: 6, to: 8, items: [{ kind: "variable", label: "sizes", insert: "sizes" }] });
    expect(labels(at("${hp; sizes, |}", { typed: " " }))).toEqual(["display", "style"]);
  });

  it("offers width and segments only after a progress display", () => {
    expect(labels(at('@{hp = 7; display: "progress", |}', { typed: " " }))).toEqual([
      "min",
      "max",
      "step",
      "buttons",
      "width",
      "segments",
      "decimals",
      "sign",
      "grouping",
      "unit",
      "style",
      "enabled",
      "sizes",
    ]);
    expect(at('@{hp = 7; display: "progress", seg|}', { typed: "g" })).toMatchObject({
      items: [{ kind: "numberOption", label: "segments", insert: "segments: ", caret: 10 }],
    });
    expect(labels(at('@{hp = 7; display: "dropdown", |}', { typed: " " }))).toEqual([
      "min",
      "max",
      "step",
      "buttons",
      "decimals",
      "sign",
      "grouping",
      "unit",
      "style",
      "enabled",
      "sizes",
    ]);
    expect(at("@{hp = 7; wi|}", { typed: "i" })).toBeUndefined();
  });

  it("suggests expressions for option values", () => {
    expect(labels(at("@{amount = 3; max: qu|}", { typed: "u" }))).toEqual(["quantity"]);
    expect(labels(at('@{size = "a"; options: {a: "A" + qu|}}', { typed: "u" }))).toEqual(["quantity"]);
    expect(labels(at("@{amount = 3; max: max(1, qu|)}", { typed: "u" }))).toEqual(["quantity"]);
  });

  it("offers the option list right after a fixed value on request", () => {
    expect(at("@{amount = 3|}", { explicit: true })).toEqual({
      from: 12,
      to: 12,
      items: [{ kind: "optionList", label: "; …", insert: "; ", caret: 2, reopen: true }],
    });
    expect(at("@{gift = true|}", { explicit: true })).toMatchObject({ items: [{ kind: "optionList" }] });
    expect(labels(at('@{size = "m" |}', { explicit: true }))).toEqual(["; …"]);
    expect(labels(at("@{amount = qu|}", { explicit: true }))).toContain("quantity");
    expect(labels(at("@{12|}", { explicit: true }))).toEqual(["; …"]);
    expect(labels(at('@{"light"|}', { explicit: true }))).toEqual(["; …"]);
    expect(at("@{qu|}", { explicit: true })).toBeUndefined();
  });

  it("offers the options of an anonymous control after its semicolon", () => {
    expect(labels(at("@{12; |}", { typed: " " }))).toEqual([
      "display",
      "min",
      "max",
      "step",
      "buttons",
      "decimals",
      "sign",
      "grouping",
      "unit",
      "style",
      "enabled",
      "sizes",
    ]);
    expect(labels(at("@{true; |}", { typed: " " }))).toEqual(["display", "style", "enabled", "sizes"]);
    expect(labels(at('@{"a"; |}', { typed: " " }))).toEqual(["display", "options", "style", "enabled", "sizes"]);
  });

  it("offers the keys of a selection inside its own value", () => {
    expect(labels(at('@{choice = "|"; options: {small, medium: "M"}}', { explicit: true }))).toEqual(["small", "medium"]);
    expect(labels(at('@{choice = "me|"; options: {small, medium: "M"}}', { typed: "e" }))).toEqual(["medium"]);
    expect(labels(at('@{size = "|"; options: sizes}', { explicit: true }))).toEqual(["small", "large"]);
  });

  it("offers the displays of the control after display:", () => {
    expect(at('@{size = "a"; display: |, options: {a}}', { explicit: true })).toMatchObject({
      from: 23,
      to: 23,
      items: [
        { kind: "display", label: '"dropdown"', insert: '"dropdown"', caret: 10 },
        { kind: "display", label: '"radio"' },
        { kind: "display", label: '"segment"' },
      ],
    });
    expect(labels(at("@{gift = true; display:|}", { typed: ":" }))).toEqual(['"square-checkmark"', '"square"', '"circle-checkmark"', '"circle"']);
    expect(labels(at("@{hp = 7; display: |}", { typed: " " }))).toEqual(['"dropdown"', '"progress"']);
    expect(labels(at("@{gift = true; display: ci|}", { typed: "i" }))).toEqual(['"circle-checkmark"', '"circle"']);
    expect(labels(at('@{size = "a"; display: "s|"}', { typed: "s" }))).toEqual(["segment"]);
    expect(at('@{size = "a"; display: |}', { typed: "(" })).toBeUndefined();
    expect(at("@{amount = 3; min: |}", { typed: " " })).toBeUndefined();
  });

  it("offers the keys of a map after a dot", () => {
    expect(at("${sizes.|}", { typed: "." })).toEqual({
      from: 8,
      to: 8,
      items: [
        { kind: "key", label: "small", insert: "small", caret: 5 },
        { kind: "key", label: "large", insert: "large", caret: 5 },
      ],
    });
    expect(labels(at("${sizes.la|}", { typed: "a" }))).toEqual(["large"]);
    expect(labels(at("${sizes.large.|}", { typed: "." }))).toEqual(["fee"]);
    expect(at("${quantity.|}", { typed: "." })).toBeUndefined();
    expect(at("${sizes.small.|}", { typed: "." })).toBeUndefined();
  });

  it("does not suggest names for the keys of a map literal", () => {
    expect(at("${ {sm|} }", { typed: "m" })).toBeUndefined();
    expect(at('@{size = "a"; options: {a, qu|}}', { typed: "u" })).toBeUndefined();
    expect(labels(at("${ {a: qu|} }", { typed: "u" }))).toEqual(["quantity"]);
    expect(labels(at("${ {a: max(1, qu|)} }", { typed: "u" }))).toEqual(["quantity"]);
  });

  it("treats the whole field as expression in expression mode", () => {
    expect(labels(at("unit|", { mode: "expression", typed: "t" }))).toEqual(["unit_price"]);
    expect(labels(at("${unit|}", { mode: "expression", typed: "t" }))).toEqual(["unit_price"]);
    expect(at("|", { mode: "expression", typed: "$" })).toBeUndefined();
  });

  it("offers tables, their columns and the key columns of a lookup", () => {
    expect(at("${#table.|}", { typed: "." })).toEqual({ from: 9, to: 9, items: [{ kind: "table", label: "slots", insert: "slots.", caret: 6, reopen: true }] });
    expect(at("${#table.slots.|}", { typed: "." })).toEqual({
      from: 15,
      to: 15,
      items: [
        { kind: "tableColumn", label: "level", insert: "level[]", caret: 6, reopen: true },
        { kind: "tableColumn", label: "slots_2", detail: "2nd", insert: "slots_2[]", caret: 8, reopen: true },
      ],
    });
    expect(at("${#table.slots.slots_2[|]}", { explicit: true })?.items.slice(0, 3)).toEqual([
      { kind: "tableColumn", label: "level", insert: "level: ", caret: 7 },
      { kind: "tableColumn", label: "slots_2", detail: "2nd", insert: "slots_2: ", caret: 9 },
      { kind: "variable", label: "quantity", detail: "2", insert: "quantity", caret: 8 },
    ]);
    expect(labels(at("${#table.slots[le|]}", { typed: "e" }))).toEqual(["level"]);
    expect(at("${#table.other.|}", { typed: "." })).toBeUndefined();
  });

  it("offers the tabs after # and the resources of a tab after its dot", () => {
    expect(at("${#|}", { typed: "#" })).toEqual({
      from: 3,
      to: 3,
      items: [
        { kind: "resourceTab", label: "color", insert: "color.", caret: 6, reopen: true },
        { kind: "resourceTab", label: "icon", insert: "icon.", caret: 5, reopen: true },
        { kind: "resourceTab", label: "image", insert: "image.", caret: 6, reopen: true },
        { kind: "resourceTab", label: "table", insert: "table.", caret: 6, reopen: true },
        { kind: "resourceTab", label: "style", insert: "style.", caret: 6, reopen: true },
      ],
    });
    expect(at("${#col|}", { typed: "l" })).toMatchObject({ from: 3, to: 6, items: [{ label: "color" }] });
    expect(at("${#color.|}", { typed: "." })).toEqual({
      from: 9,
      to: 9,
      items: [
        { kind: "color", label: "red", insert: "red", caret: 3, preview: { kind: "color", color: "#ef4444" } },
        { kind: "color", label: "blue", insert: "blue", caret: 4, preview: { kind: "color", color: "#3b82f6" } },
      ],
    });
    expect(at("${#icon.|}", { typed: "." })).toMatchObject({
      items: [
        { kind: "icon", label: "my_icon", preview: { kind: "icon", image: "url(my)" } },
        { kind: "icon", label: "heart" },
      ],
    });
    expect(labels(at("${#color.bl|}", { typed: "l" }))).toEqual(["blue"]);
    expect(at("${#style.|}", { typed: "." })).toMatchObject({
      items: [
        { kind: "style", label: "heading" },
        { kind: "style", label: "framed" },
      ],
    });
    expect(at("${#other.|}", { typed: "." })).toBeUndefined();
    expect(at('${"#|"}', { typed: "#" })).toBeUndefined();
  });

  it("offers the options of a rendered value after its semicolon", () => {
    expect(labels(at("${hp;|}", { typed: ";" }))).toEqual(["display", "style", "sizes"]);
    expect(labels(at('${hp; display: "progress", |}', { typed: " " }))).toEqual(["min", "max", "width", "segments", "style", "sizes"]);
    expect(labels(at('${hp; display: "tag", |}', { typed: " " }))).toEqual(["decimals", "sign", "grouping", "unit", "tooltip", "style", "sizes"]);
    expect(labels(at("${#image.portrait; |}", { typed: " " }))).toEqual(["display", "width", "height", "fit", "verticalAlign", "style", "sizes"]);
    expect(labels(at("@{pic = #image.portrait; |}", { typed: " " }))).toEqual(["display", "width", "height", "fit", "verticalAlign", "style", "sizes"]);
    expect(labels(at("${#image.portrait; fit: |}", { typed: " " }))).toEqual(['"contain"', '"cover"', '"stretch"']);
    expect(labels(at("${#image.portrait; verticalAlign: |}", { typed: " " }))).toEqual(['"bottom"', '"center"', '"top"']);
    expect(labels(at("${gift; display: |}", { typed: " " }))).toEqual([
      '"square-checkmark"',
      '"square"',
      '"circle-checkmark"',
      '"circle"',
      '"progress"',
      '"tag"',
    ]);
  });

  it("offers the style properties inside a style map and their values", () => {
    expect(labels(at("${hp; style: {|}}", { typed: "{" }))).toEqual(["color", "background", "fontSize", "fontWeight", "fontStyle"]);
    expect(labels(at("${hp; style: {background: |}}", { typed: " " }))).toEqual(["#color.red", "#color.blue"]);
    expect(labels(at("${hp; style: {fontStyle: |}}", { typed: " " }))).toEqual(['"normal"', '"italic"']);
    expect(labels(at("@{hp = 3; style: {color: #color.red, |}}", { typed: " " }))).toEqual(["background", "fontSize", "fontWeight", "fontStyle"]);
    expect(at("${hp; style: {color: |}}", { typed: " " })).toMatchObject({
      items: [
        { kind: "color", label: "#color.red", insert: "#color.red", preview: { kind: "color", color: "#ef4444" } },
        { kind: "color", label: "#color.blue" },
      ],
    });
    expect(labels(at("${hp; style: {color: qu|}}", { typed: "u" }))).toEqual(["quantity"]);
    expect(labels(at("${hp; style: {fontWeight: |}}", { typed: " " }))).toEqual(['"regular"', '"bold"']);
    expect(labels(at('${hp; style: {fontWeight: "b|"}}', { typed: "b" }))).toEqual(["bold"]);
    expect(at("${hp; style: {fontSize: |}}", { typed: " " })).toBeUndefined();
    expect(at("${ {|} }", { typed: "{" })).toBeUndefined();
  });

  it("treats an element style field as a style map of the element", () => {
    const style = { mode: "expression", stylePlace: "element" } as const;
    expect(labels(at("{|}", { ...style, typed: "{" }))).toEqual([
      "color",
      "background",
      "fontSize",
      "fontWeight",
      "fontStyle",
      "textAlign",
      "borderWidth",
      "borderStyle",
      "borderColor",
      "borderRadius",
      "boxBackground",
      "padding",
      "arrowStart",
      "arrowEnd",
    ]);
    expect(labels(at("{textAlign: |}", { ...style, typed: " " }))).toEqual(['"start"', '"center"', '"end"']);
    expect(labels(at("{borderStyle: |}", { ...style, typed: " " }))).toEqual(['"solid"', '"dashed"', '"dotted"', '"double"']);
    expect(labels(at("{a: {|}}", { ...style, typed: "{" }))).toBeUndefined();
  });
});

describe("complete in function bodies", () => {
  const body = { parameters: ["target", "amount"], functions: [{ name: "heal", detail: "heal(amount)" }] };
  const sheetVariables: CompletionVariable[] = [
    { name: "level", detail: "3", options: [] },
    { name: "health", detail: "12", options: [], assignable: true },
  ];
  const inBody = (sourceWithCaret: string, overrides: Partial<CompletionRequest> = {}) => {
    const caret = sourceWithCaret.indexOf("|");
    const source = sourceWithCaret.replace("|", "");
    return complete({ source, caret, mode: "body", allowDeclarations: false, explicit: false, body, ...overrides }, () => sheetVariables, resources);
  };

  it("lists the sheet variables after @, assignable ones first", () => {
    expect(labels(inBody("@|", { typed: "@" }))).toEqual(["health", "level"]);
    expect(labels(inBody("let x = @le|", { typed: "e" }))).toEqual(["level"]);
  });

  it("lists parameters, locals declared above and functions for plain names", () => {
    const completion = inBody("let bonus = 2\nif (x) {\n  |", { explicit: true });
    expect(labels(completion)).toEqual(expect.arrayContaining(["target", "amount", "bonus", "heal", "random", "floor", "true"]));
    expect(labels(completion)).not.toContain("level");
    expect(inBody("he|", { typed: "e" })?.items[0]).toMatchObject({ label: "heal", insert: "heal()", caret: 5 });
  });

  it("lists resources after # and nothing inside comments", () => {
    expect(labels(inBody("@health = #|", { typed: "#" }))).toEqual(["color", "icon", "image", "table", "style"]);
    expect(inBody("// @|", { typed: "@" })).toBeUndefined();
  });
});
