import { isEmptySegment, presentedSegment, type PresentedSegment } from "@/components/sheet/rendered-parts";
import type { EditorMark, EditorPreview } from "@/components/ui/script-editor-extensions";
import type { RenderedPart } from "@/script";

export interface TemplatePreview {
  marks: EditorMark[];
  previews: EditorPreview[];
  segments: ReadonlyMap<string, PresentedSegment>;
}

export function templatePreview(parts: readonly RenderedPart[]): TemplatePreview {
  const marks: EditorMark[] = [];
  const previews: EditorPreview[] = [];
  const segments = new Map<string, PresentedSegment>();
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
    marks.push({ from, to, mark: "code" });
    previews.push({ from, to, key, empty: isEmptySegment(segment) });
    segments.set(key, segment);
  }
  return { marks, previews, segments };
}
