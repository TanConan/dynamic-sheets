import { describe, expect, it } from "vitest";

import { parseExpressionField, parseTemplate } from "@/script/template";
import { expressionOccurrences, templateOccurrences } from "@/script/uses";

function sourcesOf(source: string, occurrences: ReturnType<typeof templateOccurrences>) {
  return occurrences.map((occurrence) => ({
    name: source.slice(occurrence.span.start, occurrence.span.end),
    expression: source.slice(occurrence.expression.start, occurrence.expression.end),
    ...(occurrence.controlOption === undefined ? {} : { controlOption: occurrence.controlOption }),
  }));
}

describe("occurrences of variables", () => {
  it("finds every identifier in a template, in source order, with its expression", () => {
    const source = "HP: ${hp / 2} of ${max(hp, hp_max)}";
    expect(sourcesOf(source, templateOccurrences(parseTemplate(source, { allowDeclarations: false })))).toEqual([
      { name: "hp", expression: "hp / 2" },
      { name: "hp", expression: "max(hp, hp_max)" },
      { name: "hp_max", expression: "max(hp, hp_max)" },
    ]);
  });

  it("counts the values and options of declarations, but not the declared names", () => {
    const source = "@{damage = strength + 1} @{rolls = 1; max: dice, buttons}";
    expect(sourcesOf(source, templateOccurrences(parseTemplate(source, { allowDeclarations: true })))).toEqual([
      { name: "strength", expression: "strength + 1" },
      { name: "dice", expression: "dice", controlOption: { control: "rolls", option: "max" } },
    ]);
  });

  it("counts option maps as options of the control without an option name", () => {
    const source = '@{rolls = 1; meter, max: dice} ${"A"; loud ? my_tag : {style: {color: #color.red}}}';
    expect(templateOccurrences(parseTemplate(source, { allowDeclarations: true })).map(({ target, controlOption }) => ({ target, controlOption }))).toEqual([
      { target: "meter", controlOption: { control: "rolls" } },
      { target: "dice", controlOption: { control: "rolls", option: "max" } },
      { target: "loud", controlOption: { control: '"A"' } },
      { target: "my_tag", controlOption: { control: '"A"' } },
      { target: "#color.red", controlOption: { control: '"A"' } },
    ]);
  });

  it("ignores strings, map keys, access keys and function names", () => {
    const source = '${"hp" + fees.small + {hp: 1}.hp + floor(level)}';
    expect(templateOccurrences(parseTemplate(source, { allowDeclarations: false })).map((occurrence) => occurrence.target)).toEqual(["fees", "level"]);
  });

  it("skips parts with syntax errors", () => {
    const source = "${hp +} ${hp}";
    expect(templateOccurrences(parseTemplate(source, { allowDeclarations: false }))).toHaveLength(1);
  });

  it("finds identifiers in expression fields with their position in the field", () => {
    const parsed = parseExpressionField("${level * 2}");
    expect(parsed.ok && expressionOccurrences(parsed.value)).toEqual([{ target: "level", span: { start: 2, end: 7 }, expression: { start: 2, end: 11 } }]);
  });

  it("counts color references and the options of interpolations", () => {
    const source = "${hp; style: {color: #color.red}} ${#color.blue}";
    expect(templateOccurrences(parseTemplate(source, { allowDeclarations: false })).map(({ target, controlOption }) => ({ target, controlOption }))).toEqual([
      { target: "hp", controlOption: undefined },
      { target: "#color.red", controlOption: { control: "hp", option: "style" } },
      { target: "#color.blue", controlOption: undefined },
    ]);
  });
});

describe("occurrences of tables", () => {
  it("counts a lookup as a use of its table and of the columns it names, or of the first column", () => {
    const source = "${#table.slots.slots_2[level: lvl]} ${#table.bonus.value[lvl]}";
    const targets = templateOccurrences(parseTemplate(source, { allowDeclarations: false })).map((occurrence) => [
      occurrence.target,
      source.slice(occurrence.span.start, occurrence.span.end),
    ]);
    expect(targets).toEqual([
      ["#table.slots", "#table.slots"],
      ["#table.slots.slots_2", "slots_2"],
      ["#table.slots.level", "level"],
      ["lvl", "lvl"],
      ["#table.bonus", "#table.bonus"],
      ["#table.bonus.value", "value"],
      ["#table.bonus[]", "["],
      ["lvl", "lvl"],
    ]);
  });
});
