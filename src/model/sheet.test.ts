import { describe, expect, it } from "vitest";

import { matchOrientedPageSizePreset, orientPageSize, pageOrientation } from "@/model/sheet";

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
