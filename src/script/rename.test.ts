import { describe, expect, it } from "vitest";

import { renameInExpressionField, renameInTemplate, type Rename } from "@/script/rename";

const plain = { allowDeclarations: false };
const withDeclarations = { allowDeclarations: true };

describe("renaming variables", () => {
  const rename: Rename = { kind: "variable", from: "strength", to: "power" };

  it("renames every reference in a template", () => {
    expect(renameInTemplate("Hit: ${strength * 2} (${signed(strength)})", plain, rename)).toBe("Hit: ${power * 2} (${signed(power)})");
  });

  it("leaves text, strings, functions and other names alone", () => {
    expect(renameInTemplate('strength ${"strength" + strength_bonus} \\${strength}', plain, rename)).toBe(
      'strength ${"strength" + strength_bonus} \\${strength}',
    );
  });

  it("renames references inside declarations and their options, but not the declared names", () => {
    expect(renameInTemplate("@{damage = strength + 1} @{strength = 3} @{rolls = 1; max: strength}", withDeclarations, rename)).toBe(
      "@{damage = power + 1} @{strength = 3} @{rolls = 1; max: power}",
    );
  });

  it("keeps templates with syntax errors unchanged where they cannot be parsed", () => {
    expect(renameInTemplate("${strength +} ${strength}", plain, rename)).toBe("${strength +} ${power}");
  });

  it("renames expression fields, with or without braces", () => {
    expect(renameInExpressionField("strength * 2", rename)).toBe("power * 2");
    expect(renameInExpressionField("${max(strength, 1)}", rename)).toBe("${max(power, 1)}");
    expect(renameInExpressionField("strength +", rename)).toBe("strength +");
  });
});

describe("renaming choice keys", () => {
  const rename: Rename = { kind: "choice-key", variable: "size", from: "large", to: "big" };

  it("renames string literals compared with the variable on either side", () => {
    expect(renameInTemplate('${size == "large" ? 2 : 1} ${"large" != size}', plain, rename)).toBe('${size == "big" ? 2 : 1} ${"big" != size}');
  });

  it("leaves comparisons with other variables and other uses of the string alone", () => {
    expect(renameInTemplate('${other == "large"} ${"large"} ${size == "small"} ${size + "large"}', plain, rename)).toBe(
      '${other == "large"} ${"large"} ${size == "small"} ${size + "large"}',
    );
  });

  it("escapes the new key", () => {
    expect(renameInExpressionField('size == "large" ? 1 : 0', { ...rename, to: 'say "hi"' })).toBe('size == "say \\"hi\\"" ? 1 : 0');
  });
});
