import { rangeForOffsets } from "@/components/sheet/text-range";
import type { Selection } from "@/script/markup";

export interface TemplateTarget {
  element: HTMLElement;
  text(): string;
  caret(): number | undefined;
  selection(): Selection | undefined;
  replace(from: number, to: number, text: string, caret: number): void;
  select(selection: Selection): void;
  caretRect(): DOMRect;
  selectionRect(): DOMRect;
}

export function textControlTarget(element: HTMLInputElement | HTMLTextAreaElement): TemplateTarget {
  const selection = (): Selection | undefined =>
    document.activeElement === element && element.selectionStart !== null && element.selectionEnd !== null
      ? { start: element.selectionStart, end: element.selectionEnd }
      : undefined;

  return {
    element,
    text: () => element.value,
    caret: () => (element.selectionStart !== null && element.selectionStart === element.selectionEnd ? element.selectionStart : undefined),
    selection,
    replace(from, to, text, caret) {
      element.setRangeText(text, from, to, "end");
      element.setSelectionRange(from + caret, from + caret);
      element.dispatchEvent(new Event("input", { bubbles: true }));
    },
    select({ start, end }) {
      element.setSelectionRange(start, end);
    },
    caretRect: () => element.getBoundingClientRect(),
    selectionRect: () => element.getBoundingClientRect(),
  };
}

export function editableTarget(element: HTMLElement): TemplateTarget {
  const currentRange = () => {
    const selection = getSelection();
    const range = selection !== null && selection.rangeCount > 0 ? selection.getRangeAt(0) : undefined;
    return range !== undefined && element.contains(range.startContainer) && element.contains(range.endContainer) ? range : undefined;
  };
  const collapsedRange = () => {
    const range = currentRange();
    return range?.collapsed ? range : undefined;
  };
  const offsetOf = (container: Node, offset: number) => {
    const before = document.createRange();
    before.selectNodeContents(element);
    before.setEnd(container, offset);
    return before.toString().length;
  };
  const select = ({ start, end }: Selection) => {
    const range = rangeForOffsets(element, start, end);
    if (range !== undefined) {
      getSelection()?.removeAllRanges();
      getSelection()?.addRange(range);
    }
  };

  return {
    element,
    text: () => element.textContent ?? "",
    caret() {
      const range = collapsedRange();
      return range === undefined ? undefined : offsetOf(range.startContainer, range.startOffset);
    },
    selection() {
      const range = currentRange();
      return range === undefined ? undefined : { start: offsetOf(range.startContainer, range.startOffset), end: offsetOf(range.endContainer, range.endOffset) };
    },
    replace(from, to, text, caret) {
      if (element.textContent === "") {
        element.replaceChildren(document.createTextNode(""));
      }
      const range = rangeForOffsets(element, from, to);
      if (range === undefined) {
        return;
      }
      range.deleteContents();
      range.insertNode(document.createTextNode(text));
      element.normalize();
      select({ start: from + caret, end: from + caret });
      element.dispatchEvent(new Event("input", { bubbles: true }));
    },
    select,
    caretRect: () => collapsedRange()?.getClientRects()[0] ?? element.getBoundingClientRect(),
    selectionRect() {
      const range = currentRange();
      const rect = range?.collapsed ? range.getClientRects()[0] : range?.getBoundingClientRect();
      return rect ?? element.getBoundingClientRect();
    },
  };
}
