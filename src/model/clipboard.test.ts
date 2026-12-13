import { describe, expect, it } from "vitest";

import { copiedElements, parseElements, serializeElements } from "@/model/clipboard";
import { createElement } from "@/model/elements";

describe("element clipboard format", () => {
  it("reads back the elements with their values", () => {
    const number = createElement("number", { x: 1, y: 2 });
    const elements = [number, createElement("label", { x: 0, y: 2 })];
    const copied = copiedElements(elements, { [number.id]: 4, other: "not copied" });

    expect(copied.values).toEqual({ [number.id]: 4 });
    expect(parseElements(serializeElements(copied))).toEqual(copied);
  });

  it("carries the resources the elements need", () => {
    const elements = [createElement("text", { x: 0, y: 0 })];
    const copied = copiedElements(elements, {}, [], { swatch: { red: { value: "#f00" } } });
    expect(parseElements(serializeElements(copied))?.resources).toEqual({ swatch: { red: { value: "#f00" } } });
  });

  it("accepts elements without values", () => {
    const elements = [createElement("checkbox", { x: 0, y: 0 })];
    expect(parseElements(JSON.stringify({ format: "dynamic-sheet-elements", version: 1, elements }))).toEqual({
      elements,
      values: {},
      groups: [],
      resources: {},
      files: {},
    });
  });

  it("ignores text that is not a list of elements", () => {
    expect(parseElements("hello")).toBeUndefined();
    expect(parseElements('{"format":"dynamic-sheet"}')).toBeUndefined();
    expect(parseElements(serializeElements({ elements: [], values: {}, groups: [], resources: {}, files: {} }))).toBeUndefined();
    expect(parseElements(JSON.stringify({ format: "dynamic-sheet-elements", version: 1, elements: [{ type: "unknown" }] }))).toBeUndefined();
  });
});
