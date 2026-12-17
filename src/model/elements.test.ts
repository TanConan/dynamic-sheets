import { describe, expect, it } from "vitest";

import {
  bottomZ,
  byZ,
  createElement,
  defaultBackgroundKey,
  defaultColorKey,
  elementDialogTabOf,
  elementDialogTabs,
  elementSchema,
  elementTypes,
  isNamedElement,
  topZ,
} from "@/model/elements";
import { copyName, uniqueName } from "@/model/names";

describe("createElement", () => {
  it.each(elementTypes)("creates a valid %s element", (type) => {
    const element = createElement(type, { x: 2, y: 3 });
    expect(elementSchema.parse(element)).toEqual(element);
    expect(element).toMatchObject({ type, x: 2, y: 3 });
  });

  it("gives input elements a unique default name", () => {
    expect(createElement("number", { x: 0, y: 0 }, ["number_1", "number_2"]).name).toBe("number_3");
    expect(createElement("choice", { x: 0, y: 0 }).name).toBe("choice_1");
  });

  it("leaves textareas without a variable name", () => {
    expect(createElement("textarea", { x: 0, y: 0 }).name).toBe("");
  });

  it("knows which elements have a name", () => {
    expect(isNamedElement(createElement("checkbox", { x: 0, y: 0 }))).toBe(true);
    expect(isNamedElement(createElement("label", { x: 0, y: 0 }))).toBe(false);
  });
});

describe("default colors", () => {
  it("gives text elements ink, controls primary and a checkbox the contrast color of its fill", () => {
    expect(elementTypes.map((type) => [type, defaultColorKey(type)])).toEqual([
      ["text", "ink"],
      ["label", "ink"],
      ["image", "ink"],
      ["shape", "ink"],
      ["textarea", "ink"],
      ["number", "primary"],
      ["checkbox", undefined],
      ["choice", "primary"],
      ["button", undefined],
    ]);
  });

  it("fills controls with primary and marks no text", () => {
    expect(elementTypes.map((type) => [type, defaultBackgroundKey(type)])).toEqual([
      ["text", undefined],
      ["label", undefined],
      ["image", undefined],
      ["shape", undefined],
      ["textarea", undefined],
      ["number", "primary"],
      ["checkbox", "primary"],
      ["choice", "primary"],
      ["button", "primary"],
    ]);
  });
});

describe("element dialog tabs", () => {
  it("starts with the element's own settings, then style and layout", () => {
    expect(elementTypes.map((type) => [type, elementDialogTabs(type)])).toEqual([
      ["text", ["content", "style", "layout"]],
      ["label", ["content", "style", "layout"]],
      ["image", ["image", "style", "layout"]],
      ["shape", ["shape", "style", "layout"]],
      ["textarea", ["variable", "style", "layout"]],
      ["number", ["variable", "style", "layout"]],
      ["checkbox", ["variable", "style", "layout"]],
      ["choice", ["variable", "options", "style", "layout"]],
      ["button", ["button", "style", "layout"]],
    ]);
  });

  it("finds the tab of every field", () => {
    expect(elementDialogTabOf("content", "text")).toBe("content");
    expect(elementDialogTabOf("style", "number")).toBe("style");
    expect(elementDialogTabOf("option:abc", "choice")).toBe("options");
    expect(elementDialogTabOf("source", "image")).toBe("image");
    expect(["name", "min", "max", "step", "segments"].map((field) => elementDialogTabOf(field as "name", "number"))).toEqual(Array(5).fill("variable"));
  });

  it("puts Enabled when into the first tab and the button's fields into its Button tab", () => {
    expect(elementDialogTabOf("enabledWhen", "checkbox")).toBe("variable");
    expect(elementDialogTabOf("enabledWhen", "button")).toBe("button");
    expect(["label", "function", "confirmation", "argument:target"].map((field) => elementDialogTabOf(field as "label", "button"))).toEqual(
      Array(4).fill("button"),
    );
  });
});

describe("uniqueName", () => {
  it("picks the first free suffix", () => {
    expect(uniqueName("total", [])).toBe("total_1");
    expect(uniqueName("total", ["total_1", "total_3"])).toBe("total_2");
  });
});

describe("copyName", () => {
  it("keeps free names and counts up taken ones", () => {
    expect(copyName("total", [])).toBe("total");
    expect(copyName("total", ["total"])).toBe("total_2");
    expect(copyName("number_1", ["number_1", "number_2"])).toBe("number_3");
    expect(copyName("", [""])).toBe("");
  });
});

describe("stacking order", () => {
  it("sorts by z and finds the top and bottom layer", () => {
    const elements = [{ z: 3 }, { z: -2 }, { z: 1 }];
    expect(byZ(elements)).toEqual([{ z: -2 }, { z: 1 }, { z: 3 }]);
    expect(topZ(elements)).toBe(3);
    expect(bottomZ(elements)).toBe(-2);
    expect(topZ([])).toBe(-1);
    expect(bottomZ([])).toBe(0);
  });
});
