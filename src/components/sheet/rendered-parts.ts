import { partsText, stringParts, type RenderedPart, type Value } from "@/script";

export function valueLabel(value: Value) {
  return partsText(stringParts(value), (reference) => reference.key);
}

export function renderedPartsToText(parts: readonly RenderedPart[]) {
  return parts.map((part) => (part.kind === "error" ? "?" : part.kind === "value" ? valueLabel(part.value) : part.text)).join("");
}
