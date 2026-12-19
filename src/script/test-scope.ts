import { failure, scriptError, success } from "@/script/errors";
import type { Scope } from "@/script/evaluator";
import type { LookupTable } from "@/script/tables";
import type { Value } from "@/script/values";
import type { ResourceScope } from "@/script/variables";

export const TEST_COLORS = ["red", "blue", "primary"];

export const TEST_ICONS = ["heart", "sword"];

export const TEST_IMAGES = ["portrait", "map"];

export const TEST_TABLES: Readonly<Record<string, LookupTable>> = {
  proficiency: {
    matching: "threshold",
    columns: [
      { key: "level", type: "number" },
      { key: "bonus", type: "number" },
    ],
    rows: [
      [5, 3],
      [1, 2],
      [9, 4],
      [9, 5],
    ],
  },
  classes: {
    matching: "exact",
    columns: [
      { key: "name", type: "text" },
      { key: "hit_die", type: "number" },
      { key: "icon", type: "icon" },
      { key: "caster", type: "boolean" },
    ],
    rows: [
      ["Fighter", 10, "sword", false],
      ["Wizard", 6, "staff", true],
      ["Rogue", null, "heart", false],
      ["Fighter", 12, null, null],
    ],
  },
  empty: { matching: "exact", columns: [], rows: [] },
};

export const NO_RESOURCES: ResourceScope = { hasResource: () => false, tableOf: () => undefined };

export function scopeOf(values: Record<string, Value>, broken: readonly string[] = []): Scope {
  return {
    lookup: (name) => {
      if (broken.includes(name)) {
        return failure(scriptError("divisionByZero", {}));
      }
      const value = values[name];
      return value === undefined ? undefined : success(value);
    },
    hasResource: (tab, key) => ({ color: TEST_COLORS, icon: TEST_ICONS, image: TEST_IMAGES, table: Object.keys(TEST_TABLES) })[tab].includes(key),
    tableOf: (key) => TEST_TABLES[key],
  };
}
