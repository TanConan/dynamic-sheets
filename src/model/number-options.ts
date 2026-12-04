import { clamp } from "@/model/clamp";

export const MAX_NUMBER_OPTIONS = 1000;

export interface NumberRangeValues {
  min: number;
  max: number;
  step: number;
}

export function numberOptions(range: NumberRangeValues): number[] | undefined {
  const count = stepCount(range) + 1;
  if (count > MAX_NUMBER_OPTIONS) {
    return undefined;
  }
  return Array.from({ length: count }, (_, index) => roundToPrecision(range.min + index * range.step));
}

export function rangeFraction(value: number, { min, max }: NumberRangeValues) {
  if (max <= min) {
    return value >= max ? 1 : 0;
  }
  return clamp((value - min) / (max - min), 0, 1);
}

export function rangeValueAt(fraction: number, range: NumberRangeValues) {
  const index = Math.round((clamp(fraction, 0, 1) * (range.max - range.min)) / range.step);
  return roundToPrecision(range.min + clamp(index, 0, stepCount(range)) * range.step);
}

function stepCount(range: NumberRangeValues) {
  return Math.max(0, Math.floor((range.max - range.min) / range.step + 1e-9));
}

export interface NumberConstraints {
  min?: number;
  max?: number;
  step?: number;
}

const DEFAULT_STEP = 1;

export function normalizeNumber(value: number, { min, max, step = DEFAULT_STEP }: NumberConstraints) {
  const base = min ?? 0;
  const stepped = base + Math.round((value - base) / step) * step;
  return Number(clamp(stepped, min ?? -Infinity, max ?? Infinity).toFixed(Math.max(decimalsOf(step), decimalsOf(base))));
}

function decimalsOf(value: number) {
  return String(value).split(".")[1]?.length ?? 0;
}

function roundToPrecision(value: number) {
  return Number(value.toFixed(10));
}
