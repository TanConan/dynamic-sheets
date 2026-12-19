import { describe, expect, it } from "vitest";

import { literalValueOf } from "@/script/map-literal";
import { parseStyleSource, withStyleEntry, withStyleReference, withStyleReferences } from "@/script/style-source";
import { referenceValue } from "@/script/values";

describe("style sources", () => {
  it("reads named styles followed by one map literal", () => {
    expect(parseStyleSource("")).toEqual({ references: [], entries: new Map(), entriesSource: "" });
    expect(parseStyleSource("{fontSize: 12}")?.references).toEqual([]);
    expect(parseStyleSource("#style.card")?.references).toEqual(["card"]);
    expect(parseStyleSource("#style.bold + #style.italic")?.references).toEqual(["bold", "italic"]);
    const combined = parseStyleSource("#style.card + #style.bold + {borderColor: #color.red}");
    expect(combined?.references).toEqual(["card", "bold"]);
    expect(literalValueOf(combined?.entries.get("borderColor"))).toEqual(referenceValue("color", "red"));
  });

  it("gives up on every other shape", () => {
    expect(parseStyleSource("danger")).toBeUndefined();
    expect(parseStyleSource("{a: 1} + #style.card")).toBeUndefined();
    expect(parseStyleSource("#style.a + danger")).toBeUndefined();
    expect(parseStyleSource("{fontSize: }")).toBeUndefined();
  });

  it("writes entries after the named styles", () => {
    expect(withStyleEntry("", "borderWidth", 1)).toBe("{borderWidth: 1}");
    expect(withStyleEntry("#style.card", "borderWidth", 1)).toBe("#style.card + {borderWidth: 1}");
    expect(withStyleEntry("#style.card + {borderWidth: 1}", "borderWidth", undefined)).toBe("#style.card");
    expect(withStyleEntry("danger", "borderWidth", 1)).toBe("danger");
  });

  it("toggles one named style and keeps the others and the entries", () => {
    expect(withStyleReference("", "bold", true)).toBe("#style.bold");
    expect(withStyleReference("#style.bold + {color: #color.red}", "italic", true)).toBe("#style.bold + #style.italic + {color: #color.red}");
    expect(withStyleReference("#style.bold + #style.italic", "bold", false)).toBe("#style.italic");
    expect(withStyleReference("#style.bold + {}", "bold", false)).toBe("");
    expect(withStyleReference("danger", "bold", true)).toBe("danger");
  });

  it("replaces the named styles", () => {
    expect(withStyleReferences("#style.card + {padding: 3}", ["box"])).toBe("#style.box + {padding: 3}");
    expect(withStyleReferences("#style.card + {padding: 3}", [])).toBe("{padding: 3}");
  });
});
