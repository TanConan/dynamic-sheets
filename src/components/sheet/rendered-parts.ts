import {
  isPresentedPart,
  isTableReference,
  partsText,
  stringParts,
  type FlowNode,
  type InlineControl,
  type PresentedPart,
  type ReferenceValue,
  type RenderedPart,
  type Span,
  type StringPart,
  type Value,
  type ValueStyle,
} from "@/script";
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

export type FlowMeta =
  | { kind: "value"; source?: Span; imageSize?: ImageSize }
  | { kind: "presented"; segment: PresentedSegment; source?: Span }
  | { kind: "reference"; reference: ReferenceValue; imageSize?: ImageSize }
  | { kind: "error"; text: string; title: string; source: Span };

export type RichNode = FlowNode<FlowMeta>;

export function flowNodesOfParts(parts: readonly StringPart[], imageSize?: ImageSize): RichNode[] {
  return parts.map((part): RichNode => {
    if (typeof part === "string") {
      return { kind: "text", text: part };
    }
    if (!isPresentedPart(part)) {
      return {
        kind: "leaf",
        meta: { kind: "reference", reference: part, ...(imageSize === undefined ? {} : { imageSize }) },
        ...(isTableReference(part) ? { block: true as const } : {}),
      };
    }
    if (part.control !== undefined || part.tag !== undefined) {
      return { kind: "leaf", meta: { kind: "presented", segment: segmentOfPart(part) } };
    }
    return {
      kind: "span",
      meta: { kind: "value", ...(part.imageSize === undefined ? {} : { imageSize: part.imageSize }) },
      ...(part.style === undefined ? {} : { style: part.style }),
      children: flowNodesOfParts(part.content, part.imageSize),
    };
  });
}

export function flowNodesOfRendered(
  parts: readonly RenderedPart[],
  errorText: (part: Extract<RenderedPart, { kind: "error" }>) => { text: string; title: string },
): RichNode[] {
  return parts.map((part): RichNode => {
    const source = part.span;
    switch (part.kind) {
      case "text":
        return { kind: "text", text: part.text, source };
      case "error":
        return { kind: "leaf", meta: { kind: "error", ...errorText(part), source } };
      case "value": {
        const segment = presentedSegment(part);
        if (segment.control !== undefined || segment.tag !== undefined) {
          return { kind: "leaf", meta: { kind: "presented", segment, source } };
        }
        return {
          kind: "span",
          meta: { kind: "value", source, ...(segment.imageSize === undefined ? {} : { imageSize: segment.imageSize }) },
          ...(segment.style === undefined ? {} : { style: segment.style }),
          children: flowNodesOfParts(segment.content, segment.imageSize),
        };
      }
    }
  });
}

function segmentOfPart({ content, control, style, tag, tooltip, imageSize }: PresentedPart): PresentedSegment {
  return {
    content,
    ...(control === undefined ? {} : { control }),
    ...(style === undefined ? {} : { style }),
    ...(tag === undefined ? {} : { tag }),
    ...(tooltip === undefined ? {} : { tooltip }),
    ...(imageSize === undefined ? {} : { imageSize }),
  };
}
