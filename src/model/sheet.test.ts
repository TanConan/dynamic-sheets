import { describe, expect, it } from "vitest";

import { createElement } from "@/model/elements";
import { createPage, createSheet, matchOrientedPageSizePreset, orientPageSize, pageOrientation, sheetSchema } from "@/model/sheet";

describe("page orientation", () => {
  it("detects and switches the orientation", () => {
    const a4 = { width: 210, height: 297 };
    expect(pageOrientation(a4)).toBe("portrait");
    expect(orientPageSize(a4, "landscape")).toEqual({ width: 297, height: 210 });
    expect(orientPageSize(a4, "portrait")).toEqual(a4);
  });

  it("recognizes presets in both orientations", () => {
    expect(matchOrientedPageSizePreset({ width: 297, height: 210 })).toBe("a4");
    expect(matchOrientedPageSizePreset({ width: 148, height: 210 })).toBe("a5");
    expect(matchOrientedPageSizePreset({ width: 100, height: 210 })).toBeUndefined();
  });
});

describe("sheet groups", () => {
  function sheetWithGroup(pageOfSecond: "same" | "other", named: boolean) {
    const sheet = createSheet("Page 1");
    const other = createPage("Page 2");
    sheet.layout.pages.push(other);
    const first = { ...createElement("text", { x: 0, y: 0 }), group: "g" };
    const second = { ...createElement("text", { x: 5, y: 0 }), group: "g" };
    sheet.layout.pages[0]?.elements.push(first);
    (pageOfSecond === "same" ? sheet.layout.pages[0] : other)?.elements.push(second);
    if (named) {
      sheet.resources.groups.push({ id: "g", key: "spells", visibleWhen: "" });
    }
    return sheet;
  }

  it("accepts groups on one page and reads elements without group fields", () => {
    expect(sheetSchema.safeParse(sheetWithGroup("same", false)).success).toBe(true);
    const sheet = createSheet("Page 1");
    const { visibleWhen: _visibleWhen, group: _group, ...legacy } = createElement("text", { x: 0, y: 0 });
    sheet.layout.pages[0]?.elements.push(legacy as never);
    const parsed = sheetSchema.parse(sheet);
    expect(parsed.layout.pages[0]?.elements[0]).toMatchObject({ visibleWhen: "", group: null });
  });

  it("rejects groups across pages, lonely anonymous groups and duplicate keys", () => {
    expect(sheetSchema.safeParse(sheetWithGroup("other", true)).success).toBe(false);
    const lonely = sheetWithGroup("same", false);
    lonely.layout.pages[0]?.elements.pop();
    expect(sheetSchema.safeParse(lonely).success).toBe(false);
    const named = sheetWithGroup("same", true);
    named.layout.pages[0]?.elements.pop();
    expect(sheetSchema.safeParse(named).success).toBe(true);
    named.resources.groups.push({ id: "h", key: "spells", visibleWhen: "" });
    expect(sheetSchema.safeParse(named).success).toBe(false);
  });
});
