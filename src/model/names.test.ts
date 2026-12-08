import { describe, expect, it } from "vitest";

import { keyFromName, keyProblem } from "@/model/names";

describe("keyProblem", () => {
  const isTaken = (key: string) => key === "taken_key";

  it("accepts the current key and free valid keys", () => {
    expect(keyProblem("taken_key", "taken_key", isTaken)).toBeUndefined();
    expect(keyProblem("free_key", undefined, isTaken)).toBeUndefined();
  });

  it("reports an empty, an invalid and a taken key", () => {
    expect(keyProblem("", "old", isTaken)).toBe("required");
    expect(keyProblem("2nd", undefined, isTaken)).toBe("invalid");
    expect(keyProblem("taken_key", "old", isTaken)).toBe("taken");
  });
});

describe("keyFromName", () => {
  it("turns a name into a unique identifier", () => {
    expect(keyFromName("Tower Shield", "icon", [])).toBe("tower_shield");
    expect(keyFromName("2 swords", "icon", [])).toBe("icon_2_swords");
    expect(keyFromName("map", "image", ["map"])).toBe("map_2");
  });

  it("gives an empty key for a name without letters or digits", () => {
    expect(keyFromName("€ – !", "icon", [])).toBe("");
  });
});
