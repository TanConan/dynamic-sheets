import { partsText, stringParts, type InlineControl, type RenderedPart, type StringPart, type Value, type ValueStyle } from "@/script";
import type { ImageSize } from "@/script/image-size";

export interface PresentedSegment {
  content: readonly StringPart[];
  control?: InlineControl;
  style?: ValueStyle;
  tag?: true;
  tooltip?: readonly StringPart[];
  imageSize?: ImageSize;
}

export function valueLabel(value: Value) {
  return partsText(stringParts(value), (reference) => reference.key);
}

export function renderedPartsToText(parts: readonly RenderedPart[]) {
  return parts.map((part) => (part.kind === "error" ? "?" : part.kind === "value" ? valueLabel(part.value) : part.text)).join("");
}

export function presentedSegment(part: Extract<RenderedPart, { kind: "value" }>): PresentedSegment {
  return {
    content: stringParts(part.value),
    ...(part.control === undefined ? {} : { control: part.control }),
    ...(part.style === undefined ? {} : { style: part.style }),
    ...(part.tag === undefined ? {} : { tag: part.tag }),
    ...(part.tooltip === undefined ? {} : { tooltip: stringParts(part.tooltip) }),
    ...(part.imageSize === undefined ? {} : { imageSize: part.imageSize }),
  };
}

export function isEmptySegment({ content, control, tag }: PresentedSegment) {
  return control === undefined && tag === undefined && content.every((part) => part === "");
}
