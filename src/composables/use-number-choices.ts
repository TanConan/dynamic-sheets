import { computed } from "vue";

import { clamp } from "@/model/clamp";
import { numberOptions, type NumberRangeValues } from "@/model/number-options";

export interface NumberChoiceState {
  value: number;
  range: NumberRangeValues | undefined;
}

export function useNumberChoices(state: () => NumberChoiceState, commit: (value: number) => void) {
  const options = computed(() => {
    const { value, range } = state();
    const values = range === undefined ? undefined : numberOptions(range);
    return values === undefined || values.includes(value) ? values : [...values, value].toSorted((a, b) => a - b);
  });

  function set(next: number) {
    if (Number.isNaN(next)) {
      return;
    }
    const { range } = state();
    commit(range === undefined ? next : clamp(next, range.min, range.max));
  }

  function commitInput(event: Event) {
    const input = event.target as HTMLInputElement;
    set(input.valueAsNumber);
    input.value = String(state().value);
  }

  function step(direction: 1 | -1) {
    const { value, range } = state();
    if (range !== undefined) {
      set(value + direction * range.step);
    }
  }

  return { options, set, commitInput, step };
}
