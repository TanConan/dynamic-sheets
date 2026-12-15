import type { StringPart } from "@/script/values";

export interface NumberFormat {
  decimals?: number;
  sign?: true;
  grouping?: true;
  unit?: readonly StringPart[];
}

export const MAX_DECIMALS = 10;

export const NUMBER_FORMAT_OPTIONS = ["decimals", "sign", "grouping", "unit"] as const;

const DEFAULT_FRACTION_DIGITS = 2;
const UNIT_SEPARATOR = " ";

let numberLocale = "en";
const formatters = new Map<string, Intl.NumberFormat>();

export function setNumberLocale(locale: string) {
  if (locale !== numberLocale) {
    numberLocale = locale;
    formatters.clear();
  }
}

export function formatNumber(value: number, format: NumberFormat = {}): string {
  const digits = format.decimals ?? DEFAULT_FRACTION_DIGITS;
  const rounded = Number(value.toFixed(digits));
  return formatterFor(format).format(Object.is(rounded, -0) ? 0 : rounded);
}

export function numberParts(value: number, format: NumberFormat = {}): readonly StringPart[] {
  const text = formatNumber(value, format);
  return format.unit === undefined || format.unit.length === 0 ? [text] : [text, UNIT_SEPARATOR, ...format.unit];
}

export function isValidDecimals(value: number) {
  return Number.isInteger(value) && value >= 0 && value <= MAX_DECIMALS;
}

function formatterFor({ decimals, sign, grouping }: NumberFormat) {
  const key = `${decimals ?? ""}|${sign === true}|${grouping === true}`;
  const cached = formatters.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const formatter = new Intl.NumberFormat(numberLocale, {
    minimumFractionDigits: decimals ?? 0,
    maximumFractionDigits: decimals ?? DEFAULT_FRACTION_DIGITS,
    useGrouping: grouping === true,
    signDisplay: sign === true ? "always" : "auto",
  });
  formatters.set(key, formatter);
  return formatter;
}
