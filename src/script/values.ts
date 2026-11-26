export type Value = number | string | boolean;

export type ValueType = "number" | "string" | "boolean";

export function typeOf(value: Value): ValueType {
  return typeof value as ValueType;
}

export function formatValue(value: Value): string {
  return typeof value === "number" ? formatNumber(value) : String(value);
}

function formatNumber(value: number) {
  const rounded = Number(value.toFixed(2));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}
