import { describe, expect, it } from "vitest";

import { variableNameProblem } from "@/script/identifiers";

const isTaken = (name: string) => name === "hp";

describe("variable name problems", () => {
  it("requires a name unless it is optional", () => {
    expect(variableNameProblem("", isTaken)).toBe("required");
    expect(variableNameProblem("", isTaken, true)).toBeUndefined();
  });

  it("rejects invalid, reserved and taken names", () => {
    expect(variableNameProblem("2nd", isTaken)).toMatchObject({ code: "invalidName" });
    expect(variableNameProblem("max", isTaken)).toMatchObject({ code: "reservedName" });
    expect(variableNameProblem("hp", isTaken)).toBe("taken");
  });

  it("accepts a free name", () => {
    expect(variableNameProblem("gold", isTaken)).toBeUndefined();
  });
});
