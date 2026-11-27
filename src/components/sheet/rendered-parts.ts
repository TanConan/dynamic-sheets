import type { RenderedPart } from "@/script";

export function renderedPartsToText(parts: readonly RenderedPart[]) {
  return parts.map((part) => (part.kind === "error" ? "?" : part.text)).join("");
}
