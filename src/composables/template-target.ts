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
