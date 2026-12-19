import { describe, expect, it } from "vitest";

import { elementTypes, isFillableElement } from "@/model/elements";
import { gridSize, rectsOverlap } from "@/model/layout";
import { sheetSchema } from "@/model/sheet";
import { createShowcaseSheet } from "@/model/showcase-sheet";
import { customStyles } from "@/model/sheet-styles";
import { DEFAULT_DISPLAYS, DISPLAYS, VALUE_DISPLAYS, type DisplayKind } from "@/script/displays";
import { SUBJECT_DISPLAYS } from "@/script/options";

describe("showcase sheet", () => {
  const sheet = createShowcaseSheet();
  const elements = sheet.layout.pages.flatMap((page) => page.elements);
  const textareaValues = elements.flatMap((element) => (element.type === "textarea" ? [String(sheet.values[element.id] ?? "")] : []));

  it("is a valid sheet", () => {
    expect(sheetSchema.safeParse(sheet).success).toBe(true);
  });

  it("keeps every element on its page without unintended overlaps", () => {
    const size = gridSize(sheet.layout.page, sheet.layout.grid);
    for (const page of sheet.layout.pages) {
      for (const element of page.elements) {
        expect(element.x + element.w, `${page.name}: ${element.type} at ${element.x}/${element.y}`).toBeLessThanOrEqual(size.columns);
        expect(element.y + element.h, `${page.name}: ${element.type} at ${element.x}/${element.y}`).toBeLessThanOrEqual(size.rows);
        const overlapping = page.elements.filter((other) => other !== element && other.z === element.z && rectsOverlap(other, element));
        expect(overlapping, `${page.name}: ${element.type} at ${element.x}/${element.y}`).toEqual([]);
      }
    }
  });

  it("shows every element type", () => {
    const shown = new Set(elements.map((element) => element.type));
    expect(elementTypes.filter((type) => !shown.has(type))).toEqual([]);
  });

  it("shows every display as an element and inline where it has an inline variant", () => {
    for (const kind of Object.keys(DISPLAYS) as DisplayKind[]) {
      for (const display of DISPLAYS[kind]) {
        expect(
          elements.some((element) => element.type === kind && element.display === display),
          `${kind} element with display ${display}`,
        ).toBe(true);
        if (display !== DEFAULT_DISPLAYS[kind] && kind in SUBJECT_DISPLAYS) {
          expect(
            textareaValues.some((value) => value.includes(`display: "${display}"`)),
            `inline ${kind} with display ${display}`,
          ).toBe(true);
        }
      }
    }
  });

  it("shows every display of rendered values", () => {
    const sources = [...textareaValues, ...elements.flatMap((element) => (element.type === "text" || element.type === "label" ? [element.content] : []))];
    for (const display of Object.values(VALUE_DISPLAYS).flat()) {
      expect(
        sources.some((source) => new RegExp(`\\$\\{[^@]*display: "${display}"`).test(source)),
        `rendered value with display ${display}`,
      ).toBe(true);
    }
  });

  it("shows conditions, named and anonymous groups and an empty group", () => {
    const named = new Set(sheet.resources.groups.map((group) => group.id));
    const groupIds = new Set(elements.flatMap((element) => (element.group === null ? [] : [element.group])));
    expect(elements.some((element) => element.visibleWhen !== "")).toBe(true);
    expect(sheet.resources.groups.some((group) => group.visibleWhen !== "" && groupIds.has(group.id))).toBe(true);
    expect([...groupIds].some((groupId) => !named.has(groupId))).toBe(true);
    expect(sheet.resources.groups.some((group) => !groupIds.has(group.id))).toBe(true);
  });

  it("shows Enabled when on every fillable element type and inline", () => {
    const fillable = elementTypes.filter((type) => elements.some((element) => element.type === type && isFillableElement(element)));
    const conditioned = new Set<string>(elements.flatMap((element) => (isFillableElement(element) && element.enabledWhen !== "" ? [element.type] : [])));
    expect(fillable.filter((type) => !conditioned.has(type))).toEqual([]);
    expect(textareaValues.some((value) => value.includes("enabled: "))).toBe(true);
  });

  it("shows named styles, built on each other, with errors and unknown ones", () => {
    const keys = new Set(sheet.resources.styles.map((namedStyle) => namedStyle.key));
    const custom = customStyles(sheet.resources.styles).map((namedStyle) => namedStyle.key);
    const used = elements.flatMap((element) => [...element.style.matchAll(/#style\.(\w+)/g)].map((match) => match[1] ?? ""));
    expect(sheet.resources.styles.some((namedStyle) => namedStyle.style.includes("#style."))).toBe(true);
    expect(used.some((key) => !keys.has(key))).toBe(true);
    expect(custom.every((key) => used.includes(key) || sheet.resources.styles.some((other) => other.style.includes(`#style.${key}`)))).toBe(true);
  });

  it("shows functions and buttons that run them", () => {
    const names = new Set(sheet.resources.functions.map((sheetFunction) => sheetFunction.name));
    const buttons = elements.flatMap((element) => (element.type === "button" ? [element] : []));
    expect(buttons.some((button) => button.confirmation !== "")).toBe(true);
    expect(buttons.some((button) => button.function === "")).toBe(true);
    expect(
      [...names].every(
        (name) => buttons.some((button) => button.function === name) || sheet.resources.functions.some((other) => other.body.includes(`${name}(`)),
      ),
    ).toBe(true);
  });
});
