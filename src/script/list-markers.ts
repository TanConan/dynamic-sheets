export const COUNTER_MARKERS = ["1", "a", "A", "i", "I"] as const;

export type CounterMarker = (typeof COUNTER_MARKERS)[number];

const ROMAN_NUMERALS: readonly (readonly [number, string])[] = [
  [1000, "m"],
  [900, "cm"],
  [500, "d"],
  [400, "cd"],
  [100, "c"],
  [90, "xc"],
  [50, "l"],
  [40, "xl"],
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];
const ALPHABET = "abcdefghijklmnopqrstuvwxyz";
const MAX_ROMAN = 3999;

export function isCounterMarker(marker: string): marker is CounterMarker {
  return (COUNTER_MARKERS as readonly string[]).includes(marker);
}

export function counterText(marker: CounterMarker, count: number): string {
  switch (marker) {
    case "1":
      return String(count);
    case "a":
      return alphabetic(count);
    case "A":
      return alphabetic(count).toUpperCase();
    case "i":
      return roman(count);
    case "I":
      return roman(count).toUpperCase();
  }
}

export function counterLabel(marker: CounterMarker, count: number): string {
  return `${counterText(marker, count)}.`;
}

function alphabetic(count: number): string {
  let rest = Math.max(1, count);
  let text = "";
  while (rest > 0) {
    rest -= 1;
    text = `${ALPHABET[rest % ALPHABET.length] ?? ""}${text}`;
    rest = Math.floor(rest / ALPHABET.length);
  }
  return text;
}

function roman(count: number): string {
  if (count < 1 || count > MAX_ROMAN) {
    return String(count);
  }
  let rest = count;
  let text = "";
  for (const [value, numeral] of ROMAN_NUMERALS) {
    while (rest >= value) {
      text += numeral;
      rest -= value;
    }
  }
  return text;
}
