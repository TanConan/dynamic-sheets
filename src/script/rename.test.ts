import { describe, expect, it } from "vitest";

import { declaredNames, renameInExpressionField, renameInTemplate, type Rename } from "@/script/rename";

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

  it("renames references in option maps", () => {
    expect(renameInTemplate('${"A"; strength, {max: strength}} @{rolls = 1; strength ? {} : {buttons: true}}', withDeclarations, rename)).toBe(
      '${"A"; power, {max: power}} @{rolls = 1; power ? {} : {buttons: true}}',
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

describe("renaming several variables at once", () => {
  it("renames all names in one pass, so a new name is never renamed again", () => {
    const rename: Rename = {
      kind: "variables",
      names: new Map([
        ["a", "a_2"],
        ["a_2", "a_3"],
      ]),
    };
    expect(renameInTemplate("${a + a_2 + b}", plain, rename)).toBe("${a_2 + a_3 + b}");
    expect(renameInExpressionField("a * 2", rename)).toBe("a_2 * 2");
  });

  it("renames the declared names too", () => {
    const rename: Rename = { kind: "variables", names: new Map([["damage", "damage_2"]]) };
    expect(renameInTemplate("@{damage = 3} ${damage * 2} @{other = damage}", withDeclarations, rename)).toBe(
      "@{damage_2 = 3} ${damage_2 * 2} @{other = damage_2}",
    );
  });

  it("leaves map keys and access keys alone, also in shorthand entries", () => {
    expect(renameInTemplate("${ {quantity, quantity_2: quantity}.quantity + m[quantity] }", plain, { kind: "variable", from: "quantity", to: "amount" })).toBe(
      "${ {quantity, quantity_2: amount}.quantity + m[amount] }",
    );
  });

  it("lists the names a template declares", () => {
    expect(declaredNames("@{damage = 3} ${damage} @{rolls = 1; max: 6} @{broken =}")).toEqual(["damage", "rolls"]);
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

describe("renaming resource references", () => {
  const rename: Rename = { kind: "references", tab: "color", names: new Map([["red", "crimson"]]) };

  it("renames the key of every reference of the tab, also in options", () => {
    expect(renameInTemplate("${#color.red} ${hp; style: {color: #color.red}} ${#color.blue}", plain, rename)).toBe(
      "${#color.crimson} ${hp; style: {color: #color.crimson}} ${#color.blue}",
    );
    expect(renameInTemplate("@{hp = 3; style: {color: #color.red}}", withDeclarations, rename)).toBe("@{hp = 3; style: {color: #color.crimson}}");
    expect(renameInExpressionField("{color: #color.red}", rename)).toBe("{color: #color.crimson}");
  });

  it("leaves other tabs and variables alone", () => {
    expect(renameInExpressionField("#other.red == red", rename)).toBe("#other.red == red");
  });
});

describe("renaming tables and their columns", () => {
  const source = "${#table.slots.slots_2[level: level]} ${#table.slots[level]} ${#table.other.slots_2[1]}";

  it("renames the table key of every lookup", () => {
    expect(renameInTemplate(source, plain, { kind: "references", tab: "table", names: new Map([["slots", "spell_slots"]]) })).toBe(
      "${#table.spell_slots.slots_2[level: level]} ${#table.spell_slots[level]} ${#table.other.slots_2[1]}",
    );
  });

  it("renames value and key columns of the table's lookups, not map access or other tables", () => {
    const rename: Rename = {
      kind: "table-columns",
      table: "slots",
      names: new Map([
        ["slots_2", "second"],
        ["level", "lvl"],
      ]),
    };
    expect(renameInTemplate(source, plain, rename)).toBe("${#table.slots.second[lvl: level]} ${#table.slots[level]} ${#table.other.slots_2[1]}");
    expect(renameInExpressionField("#table.slots[level: 3].slots_2", rename)).toBe("#table.slots[lvl: 3].slots_2");
  });

  it("names the old first column in lookups without a key column", () => {
    const rename: Rename = { kind: "table-columns", table: "slots", names: new Map(), firstColumn: "level" };
    expect(renameInTemplate(source, plain, rename)).toBe("${#table.slots.slots_2[level: level]} ${#table.slots[level: level]} ${#table.other.slots_2[1]}");
  });
});
