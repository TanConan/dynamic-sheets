import { failure, scriptError, success } from "@/script/errors";
import type { Scope } from "@/script/evaluator";
import type { Value } from "@/script/values";

export const TEST_COLORS = ["red", "blue", "primary"];

export const TEST_ICONS = ["heart", "sword"];

export function scopeOf(values: Record<string, Value>, broken: readonly string[] = []): Scope {
  return {
    lookup: (name) => {
      if (broken.includes(name)) {
        return failure(scriptError("divisionByZero", {}));
      }
      const value = values[name];
      return value === undefined ? undefined : success(value);
    },
    hasResource: (tab, key) => (tab === "color" ? TEST_COLORS : TEST_ICONS).includes(key),
  };
}
