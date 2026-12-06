import { stringParts, type RenderedPart, type Value } from "@/script";

export function valueLabel(value: Value) {
  return stringParts(value)
    .map((part) => (typeof part === "string" ? part : part.key))
    .join("");
}

export function renderedPartsToText(parts: readonly RenderedPart[]) {
  return parts.map((part) => (part.kind === "error" ? "?" : part.kind === "value" ? valueLabel(part.value) : part.text)).join("");
}
