export interface NumberConstraints {
  min?: number;
  max?: number;
  step?: number;
}

const DEFAULT_STEP = 1;

export function normalizeNumber(value: number, { min, max, step = DEFAULT_STEP }: NumberConstraints) {
  const base = min ?? 0;
  const stepped = base + Math.round((value - base) / step) * step;
  const clamped = Math.min(Math.max(stepped, min ?? -Infinity), max ?? Infinity);
  return Number(clamped.toFixed(Math.max(decimalsOf(step), decimalsOf(base))));
}

function decimalsOf(value: number) {
  return String(value).split(".")[1]?.length ?? 0;
}
