export const MAX_NUMBER_OPTIONS = 1000;

export interface NumberRangeValues {
  min: number;
  max: number;
  step: number;
}

export function numberOptions(range: NumberRangeValues): number[] | undefined {
  const count = Math.floor((range.max - range.min) / range.step + 1e-9) + 1;
  if (count > MAX_NUMBER_OPTIONS) {
    return undefined;
  }
  return Array.from({ length: count }, (_, index) => roundToPrecision(range.min + index * range.step));
}

export function clampToRange(value: number, range: NumberRangeValues) {
  return Math.min(Math.max(value, range.min), range.max);
}

function roundToPrecision(value: number) {
  return Number(value.toFixed(10));
}
