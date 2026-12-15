import { EditorSelection, EditorState, Prec, StateEffect, StateField, type Extension, type SelectionRange, type Transaction } from "@codemirror/state";
import { Decoration, EditorView, keymap, WidgetType, type DecorationSet } from "@codemirror/view";

import { closingBrace, indentLines, lineBreak, type TextReplacement } from "@/script/code-editing";

export interface EditorMark {
  from: number;
  to: number;
  mark: string;
}

export interface EditorPreview {
  from: number;
  to: number;
  key: string;
  empty: boolean;
}

export interface SourceItems<Item> {
  source: string;
  items: readonly Item[];
}

export interface PreviewMount {
  mount(container: HTMLElement, preview: EditorPreview): void;
  unmount(container: HTMLElement): void;
}

export const setMarks = StateEffect.define<readonly EditorMark[]>();
export const setPreviews = StateEffect.define<readonly EditorPreview[]>();
const setFocused = StateEffect.define<boolean>();

const marksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, transaction) {
    const next = transaction.effects.find((effect) => effect.is(setMarks));
    if (next === undefined) {
      return marks.map(transaction.changes);
    }
    const length = transaction.newDoc.length;
    const ranges = (next.value as readonly EditorMark[])
      .filter((mark) => mark.from < mark.to && mark.to <= length)
      .map((mark) => Decoration.mark({ class: `cm-mark-${mark.mark}` }).range(mark.from, mark.to));
    return Decoration.set(ranges, true);
  },
  provide: (field) => EditorView.decorations.from(field),
});

const previewsField = StateField.define<readonly EditorPreview[]>({
  create: () => [],
  update(previews, transaction) {
    const next = transaction.effects.find((effect) => effect.is(setPreviews));
    if (next !== undefined) {
      const length = transaction.newDoc.length;
      return (next.value as readonly EditorPreview[]).filter((preview) => preview.from < preview.to && preview.to <= length);
    }
    return transaction.docChanged ? mapPreviews(previews, transaction) : previews;
  },
});

const focusedField = StateField.define<boolean>({
  create: () => false,
  update: (focused, transaction) => transaction.effects.reduce((current, effect) => (effect.is(setFocused) ? effect.value : current), focused),
});

function mapPreviews(previews: readonly EditorPreview[], transaction: Transaction) {
  return previews.flatMap((preview) => {
    const from = transaction.changes.mapPos(preview.from, 1);
    const to = transaction.changes.mapPos(preview.to, -1);
    return from < to ? [{ ...preview, from, to }] : [];
  });
}

export function touchesRange(preview: Pick<EditorPreview, "from" | "to">, range: Pick<SelectionRange, "from" | "to" | "empty">) {
  if (range.empty) {
    return preview.from <= range.from && range.from <= preview.to;
  }
  const inside = (position: number) => preview.from < position && position < preview.to;
  return inside(range.from) || inside(range.to);
}

class PreviewWidget extends WidgetType {
  constructor(
    readonly preview: EditorPreview,
    readonly previewMount: PreviewMount,
  ) {
    super();
  }

  override eq(other: PreviewWidget) {
    return other.preview.key === this.preview.key;
  }

  override toDOM() {
    const widget = document.createElement("span");
    widget.className = this.preview.empty ? "cm-preview cm-preview--empty" : "cm-preview";
    const content = document.createElement("span");
    content.inert = true;
    widget.append(content);
    this.previewMount.mount(content, this.preview);
    return widget;
  }

  override destroy(dom: HTMLElement) {
    const content = dom.firstElementChild;
    if (content instanceof HTMLElement) {
      this.previewMount.unmount(content);
    }
  }

  override ignoreEvent() {
    return false;
  }

  override coordsAt(dom: HTMLElement, pos: number) {
    const rects = dom.getClientRects();
    const rect = pos === 0 ? rects[0] : rects[rects.length - 1];
    if (rect === undefined) {
      return null;
    }
    const x = pos === 0 ? rect.left : rect.right;
    return { left: x, right: x, top: rect.top, bottom: rect.bottom };
  }
}

function isInsideRange(preview: Pick<EditorPreview, "from" | "to">, range: Pick<SelectionRange, "from" | "to" | "empty">) {
  return !range.empty && range.from <= preview.from && preview.to <= range.to;
}

const selectedPreview = Decoration.mark({ class: "cm-preview-selected", inclusive: true });

function shownPreviews(state: EditorState) {
  const focused = state.field(focusedField);
  return state.field(previewsField).filter((preview) => !focused || !state.selection.ranges.some((range) => touchesRange(preview, range)));
}

function previewDecorations(previewMount: PreviewMount) {
  return EditorView.decorations.compute([previewsField, focusedField, "selection"], (state) =>
    Decoration.set(
      shownPreviews(state).map((preview) => Decoration.replace({ widget: new PreviewWidget(preview, previewMount) }).range(preview.from, preview.to)),
      true,
    ),
  );
}

function selectedPreviewDecorations() {
  return Prec.low(
    EditorView.decorations.compute([previewsField, focusedField, "selection"], (state) => {
      const selected = state.field(focusedField)
        ? shownPreviews(state).filter((preview) => state.selection.ranges.some((range) => isInsideRange(preview, range)))
        : [];
      return Decoration.set(
        selected.map((preview) => selectedPreview.range(preview.from, preview.to)),
        true,
      );
    }),
  );
}

function isStrictlyInside(preview: Pick<EditorPreview, "from" | "to">, position: number) {
  return preview.from < position && position < preview.to;
}

function extendedHead(previews: readonly EditorPreview[], range: SelectionRange, previousHead: number) {
  const entered = previews.find((preview) => isStrictlyInside(preview, range.head) && !isStrictlyInside(preview, range.anchor));
  if (entered === undefined || range.head === previousHead) {
    return range.head;
  }
  return range.head > previousHead ? entered.to : entered.from;
}

const wholePreviewSelection = EditorState.transactionFilter.of((transaction) => {
  const { selection } = transaction;
  const previous = transaction.startState.selection;
  const byKeyboard = transaction.isUserEvent("select") && !transaction.isUserEvent("select.pointer");
  if (selection === undefined || !byKeyboard || transaction.docChanged || selection.ranges.length !== previous.ranges.length) {
    return transaction;
  }
  const previews = transaction.startState.field(previewsField);
  let snapped = false;
  const ranges = selection.ranges.map((range, index) => {
    const before = previous.ranges[index];
    if (range.empty || before === undefined || before.anchor !== range.anchor) {
      return range;
    }
    const head = extendedHead(previews, range, before.head);
    snapped ||= head !== range.head;
    return EditorSelection.range(range.anchor, head);
  });
  return snapped ? [transaction, { selection: EditorSelection.create(ranges, selection.mainIndex), sequential: true }] : transaction;
});

export function livePreview(previewMount: PreviewMount): Extension {
  return [
    marksField,
    previewsField,
    focusedField,
    EditorView.focusChangeEffect.of((_state, focusing) => setFocused.of(focusing)),
    previewDecorations(previewMount),
    selectedPreviewDecorations(),
    wholePreviewSelection,
  ];
}

export function singleLine(): Extension {
  return [
    EditorState.transactionFilter.of((transaction) => {
      if (!transaction.docChanged || transaction.newDoc.lines === 1) {
        return transaction;
      }
      const joined = transaction.newDoc.toString().replace(/\r?\n/g, " ");
      return [transaction, { changes: { from: 0, to: transaction.newDoc.length, insert: joined }, sequential: true }];
    }),
    keymap.of([{ key: "Enter", run: () => true }]),
  ];
}

function replaceWith(view: EditorView, replacement: TextReplacement) {
  view.dispatch({
    changes: { from: replacement.from, to: replacement.to, insert: replacement.insert },
    selection: { anchor: replacement.selection.start, head: replacement.selection.end },
    userEvent: "input",
    scrollIntoView: true,
  });
  return true;
}

function selectionOf(view: EditorView) {
  const { from, to } = view.state.selection.main;
  return { start: from, end: to };
}

export function codeEditingKeys(): Extension {
  let tabReleased = false;
  return [
    EditorView.focusChangeEffect.of((_state, focusing) => {
      if (focusing) {
        tabReleased = false;
      }
      return null;
    }),
    keymap.of([
      {
        key: "Tab",
        run: (view) => !tabReleased && replaceWith(view, indentLines(view.state.doc.toString(), selectionOf(view), false)),
        shift: (view) => !tabReleased && replaceWith(view, indentLines(view.state.doc.toString(), selectionOf(view), true)),
      },
      { key: "Enter", run: (view) => replaceWith(view, lineBreak(view.state.doc.toString(), selectionOf(view))) },
      {
        key: "Escape",
        run: () => {
          if (tabReleased) {
            return false;
          }
          tabReleased = true;
          return true;
        },
      },
    ]),
    EditorView.inputHandler.of((view, from, to, text) => {
      if (text !== "}") {
        return false;
      }
      const replacement = closingBrace(view.state.doc.toString(), { start: from, end: to });
      return replacement !== undefined && replaceWith(view, replacement);
    }),
  ];
}
