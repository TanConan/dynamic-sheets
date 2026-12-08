import { failure, scriptError, success } from "@/script/errors";
import type { Scope } from "@/script/evaluator";
import type { Value } from "@/script/values";

export const TEST_COLORS = ["red", "blue", "primary"];

export const TEST_ICONS = ["heart", "sword"];

export const TEST_IMAGES = ["portrait", "map"];

export function scopeOf(values: Record<string, Value>, broken: readonly string[] = []): Scope {
  return {
    lookup: (name) => {
      if (broken.includes(name)) {
        return failure(scriptError("divisionByZero", {}));
      }
      const value = values[name];
      return value === undefined ? undefined : success(value);
    },
    hasResource: (tab, key) => ({ color: TEST_COLORS, icon: TEST_ICONS, image: TEST_IMAGES })[tab].includes(key),
  };
}
