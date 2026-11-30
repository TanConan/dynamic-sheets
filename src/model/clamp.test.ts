import { describe, expect, it } from "vitest";

import { clamp } from "@/model/clamp";

describe("clamp", () => {
  it("keeps a value inside its bounds", () => {
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clamp(4, 0, 10)).toBe(4);
  });

  it("prefers the minimum when the bounds cross", () => {
    expect(clamp(5, 3, 1)).toBe(3);
  });
});
