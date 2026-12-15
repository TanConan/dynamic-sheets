import { EditorView } from "@codemirror/view";

export const TEXT_CONTROLS = "input, textarea, [role='combobox'], [role='textbox']";

export type TextControlSelection = "all" | { start: number; end: number } | undefined;

export function focusTextControl(control: HTMLElement, selection: TextControlSelection) {
  const editor = EditorView.findFromDOM(control);
  if (editor !== null) {
    editor.focus();
    const length = editor.state.doc.length;
    const range = selection === "all" ? { start: 0, end: length } : selection;
    if (range !== undefined) {
      editor.dispatch({ selection: { anchor: Math.min(range.start, length), head: Math.min(range.end, length) }, scrollIntoView: true });
    }
    return;
  }
  control.focus();
  if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
    if (selection === "all") {
      control.select();
    } else if (selection !== undefined) {
      control.setSelectionRange(selection.start, selection.end);
    }
  }
}
