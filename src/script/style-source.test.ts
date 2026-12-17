import { describe, expect, it } from "vitest";

import { literalValueOf } from "@/script/map-literal";
import { parseStyleSource, withStyleBase, withStyleEntry } from "@/script/style-source";
import { referenceValue } from "@/script/values";

describe("style sources", () => {
  it("reads an empty style, a map literal, a named style and a named style with changes", () => {
    expect(parseStyleSource("")).toEqual({ base: undefined, entries: new Map(), entriesSource: "" });
    expect(parseStyleSource("{fontSize: 12}")?.base).toBeUndefined();
    expect(parseStyleSource("#style.card")?.base).toBe("card");
    const combined = parseStyleSource("#style.card + {borderColor: #color.red}");
    expect(combined?.base).toBe("card");
    expect(literalValueOf(combined?.entries.get("borderColor"))).toEqual(referenceValue("color", "red"));
  });

  it("gives up on every other shape", () => {
    expect(parseStyleSource("danger")).toBeUndefined();
    expect(parseStyleSource("{a: 1} + #style.card")).toBeUndefined();
    expect(parseStyleSource("#style.a + #style.b")).toBeUndefined();
    expect(parseStyleSource("{fontSize: }")).toBeUndefined();
  });

  it("writes entries next to the named style", () => {
    expect(withStyleEntry("", "borderWidth", 1)).toBe("{borderWidth: 1}");
    expect(withStyleEntry("#style.card", "borderWidth", 1)).toBe("#style.card + {borderWidth: 1}");
    expect(withStyleEntry("#style.card + {borderWidth: 1}", "borderWidth", undefined)).toBe("#style.card");
    expect(withStyleEntry("danger", "borderWidth", 1)).toBe("danger");
  });

  it("sets and removes the named style and keeps the entries", () => {
    expect(withStyleBase("", "card")).toBe("#style.card");
    expect(withStyleBase("{padding: 3}", "card")).toBe("#style.card + {padding: 3}");
    expect(withStyleBase("#style.card + {padding: 3}", "box")).toBe("#style.box + {padding: 3}");
    expect(withStyleBase("#style.card + {padding: 3}", undefined)).toBe("{padding: 3}");
    expect(withStyleBase("#style.card + {}", undefined)).toBe("");
  });
});
