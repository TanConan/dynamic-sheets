import { flowNodesOfRendered, isEmptySegment, presentedSegment, type FlowMeta, type PresentedSegment } from "@/components/sheet/rendered-parts";
import { styleProperties } from "@/components/sheet/sheet-style";
import type { EditorBlockLine, EditorLineMarker, EditorMark, EditorPreview, EditorPreviewContent } from "@/components/ui/script-editor-extensions";
import { layoutFlow, type FlowItem, type ListMarker, type RenderedPart, type ValueStyle, type WrapperRange } from "@/script";

export interface TemplatePreview {
  marks: EditorMark[];
  previews: EditorPreview[];
  segments: ReadonlyMap<string, PresentedSegment>;
}

export function templatePreview(
  parts: readonly RenderedPart[],
  wrappers: readonly WrapperRange[],
  blocks: boolean,
  iconImage: (key: string) => string | undefined,
): TemplatePreview {
  const marks: EditorMark[] = [];
  const previews: EditorPreview[] = [];
  const segments = new Map<string, PresentedSegment>();
  const wrappersByStart = new Map(wrappers.map((wrapper) => [wrapper.from, wrapper]));
  const lines = blocks ? blockLines(parts, iconImage) : new Map<number, EditorBlockLine>();
  for (const part of parts) {
    const { start: from, end: to } = part.span;
    if (part.kind === "text") {
      continue;
    }
    if (part.kind === "error" || (part.errors?.length ?? 0) > 0) {
      marks.push({ from, to, mark: "error" });
      continue;
    }
    const segment = presentedSegment(part);
    const key = JSON.stringify(segment);
    const wrapper = wrappersByStart.get(from);
    const content = wrapper?.to === to && segment.control === undefined ? contentOf(wrapper, segment.style) : undefined;
    const line = lines.get(from);
    marks.push({ from, to, mark: content === undefined ? "code" : "wrapper" });
    previews.push({ from, to, key, empty: isEmptySegment(segment), ...(content === undefined ? {} : { content }), ...(line === undefined ? {} : { line }) });
    segments.set(key, segment);
  }
  return { marks, previews, segments };
}

function contentOf(wrapper: WrapperRange, style: ValueStyle | undefined): EditorPreviewContent {
  const css = style === undefined ? "" : cssText(styleProperties(style));
  return {
    from: wrapper.contentFrom,
    to: wrapper.contentTo,
    ...(css === "" ? {} : { style: css }),
    code: wrapper.code.map(({ start, end }) => ({ from: start, to: end })),
    escapes: wrapper.escapes,
  };
}

function cssText(properties: Record<string, string>) {
  return Object.entries(properties)
    .map(([name, value]) => `${name.startsWith("--") ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}: ${value}`)
    .join("; ");
}

function lineMarker(marker: ListMarker, iconImage: (key: string) => string | undefined): EditorLineMarker {
  return marker.kind === "text" ? marker : { kind: "icon", image: iconImage(marker.key) ?? "none" };
}

function blockLines(parts: readonly RenderedPart[], iconImage: (key: string) => string | undefined): Map<number, EditorBlockLine> {
  const flow = layoutFlow(flowNodesOfRendered(parts, () => ({ text: "", title: "" })));
  const lines = new Map<number, EditorBlockLine>();
  const add = (meta: FlowMeta, line: EditorBlockLine) => {
    if (meta.kind === "value" && meta.source !== undefined) {
      lines.set(meta.source.start, line);
    }
  };
  for (const item of flow as readonly FlowItem<FlowMeta>[]) {
    if (item.kind === "block") {
      add(item.meta, { indent: item.style.indent ?? 0 });
    } else if (item.kind === "list") {
      for (const listItem of item.items) {
        add(listItem.meta, { indent: Math.max(1, listItem.style.indent ?? 0), marker: lineMarker(listItem.marker, iconImage) });
      }
    }
  }
  return lines;
}
