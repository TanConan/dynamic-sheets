import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  chooseForAll,
  commonChoice,
  defaultChoices,
  isChoiceAvailable,
  planResourcePaste,
  resolveResourcePaste,
  type ResourcePastePlan,
} from "@/model/resource-paste";
import { iconKind, RESOURCE_KINDS, tableKind } from "@/model/resource-kinds";
import { sameContent, validResources, type ResourceKind } from "@/model/resources";

const swatches: ResourceKind = {
  tab: "swatch",
  referenceTab: "color",
  schema: z.object({ value: z.string() }),
  resourcesOf: () => ({}),
  add: () => undefined,
  renameReferences: (content) => content,
};

const gradients: ResourceKind = {
  tab: "gradient",
  referenceTab: "color",
  schema: z.object({ stops: z.array(z.string()) }),
  resourcesOf: () => ({}),
  add: () => undefined,
  renameReferences: (content, renames) => {
    const { stops } = content as { stops: string[] };
    return { stops: stops.map((stop) => renames.get("swatch")?.get(stop) ?? stop) };
  },
};

const kinds = [swatches, gradients];

function entryIds(plan: ResourcePastePlan) {
  return plan.entries.map((entry) => entry.id);
}

describe("planning a resource paste", () => {
  it("lists new resources and resources whose key holds other content, but reuses identical ones silently", () => {
    const plan = planResourcePaste(
      { swatch: { red: { value: "#f00" }, blue: { value: "#00f" }, green: { value: "#0f0" } } },
      { swatch: { red: { value: "#e00" }, blue: { value: "#00f" } } },
      kinds,
    );
    expect(entryIds(plan)).toEqual(["swatch.red", "swatch.green"]);
    expect(plan.entries[0]).toMatchObject({ key: "red", copyKey: "red_2", existing: { content: { value: "#e00" } } });
    expect(plan.entries[1]).toMatchObject({ key: "green", copyKey: "green" });
    expect(plan.entries[1]?.existing).toBeUndefined();
  });

  it("lists nothing when every resource already exists with the same content", () => {
    const resources = { swatch: { red: { value: "#f00" } }, gradient: { warm: { stops: ["red"] } } };
    expect(planResourcePaste(resources, resources, kinds).entries).toEqual([]);
  });

  it("lists resources that are only needed indirectly as entries of their own", () => {
    const plan = planResourcePaste({ gradient: { warm: { stops: ["red"] } }, swatch: { red: { value: "#f00" } } }, {}, kinds);
    expect(entryIds(plan)).toEqual(["swatch.red", "gradient.warm"]);
  });

  it("picks copy keys that are free in the target and among the pasted resources", () => {
    const plan = planResourcePaste(
      { swatch: { red: { value: "#f00" }, red_2: { value: "#f11" } } },
      { swatch: { red: { value: "#e00" }, red_2: { value: "#e11" }, red_3: { value: "#e22" } } },
      kinds,
    );
    expect(plan.entries.map((entry) => entry.copyKey)).toEqual(["red_4", "red_5"]);
  });
});

describe("choosing what happens to pasted resources", () => {
  const plan = planResourcePaste({ swatch: { red: { value: "#f00" }, green: { value: "#0f0" } } }, { swatch: { red: { value: "#e00" } } }, kinds);

  it("uses the existing resource by default when there is one, otherwise copies", () => {
    expect(defaultChoices(plan)).toEqual({ "swatch.red": "existing", "swatch.green": "copy" });
  });

  it("offers 'use existing' only where the key exists", () => {
    const [red, green] = plan.entries;
    expect(red !== undefined && isChoiceAvailable(red, "existing")).toBe(true);
    expect(green !== undefined && isChoiceAvailable(green, "existing")).toBe(false);
    expect(green !== undefined && isChoiceAvailable(green, "skip")).toBe(true);
  });

  it("selects a choice for all only when every entry has it", () => {
    expect(commonChoice(plan, defaultChoices(plan))).toBeUndefined();
    expect(commonChoice(plan, chooseForAll(plan, defaultChoices(plan), "skip"))).toBe("skip");
  });

  it("sets 'use existing' for all only on the entries that can use it", () => {
    const choices = chooseForAll(plan, chooseForAll(plan, defaultChoices(plan), "skip"), "existing");
    expect(choices).toEqual({ "swatch.red": "existing", "swatch.green": "skip" });
  });
});

describe("resolving a resource paste", () => {
  const plan = planResourcePaste(
    { swatch: { red: { value: "#f00" }, green: { value: "#0f0" } }, gradient: { warm: { stops: ["red", "green"] } } },
    { swatch: { red: { value: "#e00" } } },
    kinds,
  );

  it("adds copies under their free keys and lets copied resources follow the renames", () => {
    const resolved = resolveResourcePaste(plan, { "swatch.red": "copy", "swatch.green": "copy", "gradient.warm": "copy" }, kinds);
    expect(resolved.added).toEqual([
      { tab: "swatch", key: "red_2", content: { value: "#f00" } },
      { tab: "swatch", key: "green", content: { value: "#0f0" } },
      { tab: "gradient", key: "warm", content: { stops: ["red_2", "green"] } },
    ]);
    expect(resolved.renames).toEqual(new Map([["swatch", new Map([["red", "red_2"]])]]));
  });

  it("adds nothing for resources that use the existing one or are skipped", () => {
    const resolved = resolveResourcePaste(plan, { "swatch.red": "existing", "swatch.green": "skip", "gradient.warm": "copy" }, kinds);
    expect(resolved.added).toEqual([{ tab: "gradient", key: "warm", content: { stops: ["red", "green"] } }]);
    expect(resolved.renames.size).toBe(0);
  });
});

describe("resource contents", () => {
  it("compares contents structurally, regardless of key order", () => {
    expect(sameContent({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
    expect(sameContent({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameContent([1], { 0: 1 })).toBe(false);
  });

  it("keeps only resources of known tabs with valid content", () => {
    expect(validResources({ swatch: { red: { value: "#f00" }, broken: { value: 3 } }, unknown: { x: {} } }, kinds)).toEqual({
      swatch: { red: { value: "#f00" } },
    });
  });

  it("renames the resources a pasted table names in its cells when they are copied under another key", () => {
    const table = {
      matching: "exact",
      columns: [
        { key: "name", label: "", type: "text" },
        { key: "icon", label: "", type: "icon" },
      ],
      rows: [
        ["Sword", "blade"],
        ["Axe", null],
      ],
    };
    const copied = { icons: { blade: { file: "a".repeat(64) } }, tables: { weapons: table } };
    const target = { icons: { blade: { file: "b".repeat(64) } }, tables: { weapons: table } };
    const plan = planResourcePaste(validResources(copied, RESOURCE_KINDS), target, [iconKind, tableKind]);
    expect(entryIds(plan)).toEqual(["icons.blade"]);

    const changed = { ...copied, tables: { weapons: { ...table, rows: [["Sword", "blade"]] } } };
    const changedPlan = planResourcePaste(changed, target, [iconKind, tableKind]);
    const { added } = resolveResourcePaste(changedPlan, { "icons.blade": "copy", "tables.weapons": "copy" }, [iconKind, tableKind]);
    expect(added).toEqual([
      { tab: "icons", key: "blade_2", content: { file: "a".repeat(64) } },
      { tab: "tables", key: "weapons_2", content: { ...table, rows: [["Sword", "blade_2"]] } },
    ]);
  });
});
