import { onBeforeUnmount, type ShallowRef } from "vue";

import { parseTemplate, type TemplateOptions } from "@/script";

export const TEMPLATE_CODE_HIGHLIGHT = "template-code";
export const TEMPLATE_ERROR_HIGHLIGHT = "template-error";

const isSupported = typeof Highlight === "function" && "highlights" in CSS;

const sharedHighlights = isSupported ? registerHighlights() : undefined;

function registerHighlights() {
  const code = new Highlight();
  const error = new Highlight();
  CSS.highlights.set(TEMPLATE_CODE_HIGHLIGHT, code);
  CSS.highlights.set(TEMPLATE_ERROR_HIGHLIGHT, error);
  return { code, error };
}

export function useTemplateHighlights(element: Readonly<ShallowRef<HTMLElement | null>>, options: TemplateOptions) {
  let ranges: Range[] = [];

  function clear() {
    for (const range of ranges) {
      sharedHighlights?.code.delete(range);
      sharedHighlights?.error.delete(range);
    }
    ranges = [];
  }

  function update() {
    clear();
    const root = element.value;
    if (sharedHighlights === undefined || root === null) {
      return;
    }

    const template = parseTemplate(root.textContent ?? "", options);
    for (const part of template.parts) {
      if (part.kind === "text") {
        continue;
      }
      const range = rangeForOffsets(root, part.span.start, part.span.end);
      if (range !== undefined) {
        (part.kind === "invalid" ? sharedHighlights.error : sharedHighlights.code).add(range);
        ranges.push(range);
      }
    }
  }

  onBeforeUnmount(clear);

  return { update, clear };
}

function rangeForOffsets(root: Node, start: number, end: number): Range | undefined {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let offset = 0;
  let hasStart = false;

  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (!hasStart && start <= offset + length) {
      range.setStart(node, start - offset);
      hasStart = true;
    }
    if (hasStart && end <= offset + length) {
      range.setEnd(node, end - offset);
      return range;
    }
    offset += length;
  }

  return undefined;
}
