import {
  EditorSelection,
  EditorState,
  Prec,
  RangeSet,
  StateEffect,
  StateField,
  type Extension,
  type Range,
  type SelectionRange,
  type Transaction,
} from "@codemirror/state";
import { Decoration, EditorView, keymap, WidgetType, type DecorationSet } from "@codemirror/view";

import { closingBrace, indentLines, lineBreak, type TextReplacement } from "@/script/code-editing";

export interface EditorMark {
  from: number;
  to: number;
  mark: string;
}

export interface EditorRange {
  from: number;
  to: number;
}

export interface EditorPreviewContent extends EditorRange {
  style?: string;
  code: readonly EditorRange[];
  escapes: readonly number[];
}

export type EditorLineMarker = { kind: "text"; text: string } | { kind: "icon"; image: string };

export interface EditorBlockLine {
  indent: number;
  marker?: EditorLineMarker;
}

export interface EditorPreview {
  from: number;
  to: number;
  key: string;
  empty: boolean;
  content?: EditorPreviewContent;
  line?: EditorBlockLine;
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
export const setSourceMode = StateEffect.define<boolean>();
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

const sourceModeField = StateField.define<boolean>({
  create: () => false,
  update: (sourceMode, transaction) => transaction.effects.reduce((current, effect) => (effect.is(setSourceMode) ? effect.value : current), sourceMode),
});

function mapPreviews(previews: readonly EditorPreview[], transaction: Transaction) {
  return previews.flatMap((preview): EditorPreview[] => {
    const from = transaction.changes.mapPos(preview.from, 1);
    const to = transaction.changes.mapPos(preview.to, -1);
    if (from >= to) {
      return [];
    }
    const { content, ...rest } = preview;
    if (content === undefined) {
      return [{ ...rest, from, to }];
    }
    const map = (range: EditorRange) => ({ from: transaction.changes.mapPos(range.from, -1), to: transaction.changes.mapPos(range.to, 1) });
    const mapped: EditorPreviewContent = {
      ...content,
      ...map(content),
      code: content.code.map(map),
      escapes: content.escapes.map((position) => transaction.changes.mapPos(position, 1)),
    };
    return [{ ...rest, from, to, content: mapped }];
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

function isEditingContent(preview: EditorPreview, state: EditorState): preview is EditorPreview & { content: EditorPreviewContent } {
  const { content } = preview;
  return content !== undefined && state.field(focusedField) && state.selection.ranges.some((range) => touchesRange(content, range));
}

function shownPreviews(state: EditorState) {
  if (state.field(sourceModeField)) {
    return [];
  }
  const focused = state.field(focusedField);
  return state
    .field(previewsField)
    .filter((preview) =>
      preview.content === undefined ? !focused || !state.selection.ranges.some((range) => touchesRange(preview, range)) : !isEditingContent(preview, state),
    );
}

function editedContents(state: EditorState) {
  return state.field(sourceModeField) ? [] : state.field(previewsField).filter((preview) => isEditingContent(preview, state));
}

function hiddenRanges(preview: EditorPreview & { content: EditorPreviewContent }): EditorRange[] {
  const { content } = preview;
  return [
    { from: preview.from, to: content.from },
    ...content.escapes.map((position) => ({ from: position, to: position + 1 })),
    { from: content.to, to: preview.to },
  ].filter((range) => range.from < range.to);
}

const hiddenSource = Decoration.replace({});
const codeMark = Decoration.mark({ class: "cm-mark-code" });

function previewDecorations(previewMount: PreviewMount) {
  return EditorView.decorations.compute([previewsField, focusedField, sourceModeField, "selection"], (state) => {
    const widgets = shownPreviews(state).map((preview) =>
      Decoration.replace({ widget: new PreviewWidget(preview, previewMount) }).range(preview.from, preview.to),
    );
    const contents = editedContents(state).flatMap((preview): Range<Decoration>[] => {
      const { content } = preview;
      return [
        ...hiddenRanges(preview).map((range) => hiddenSource.range(range.from, range.to)),
        ...(content.from < content.to
          ? [
              Decoration.mark({ class: "cm-preview-content", attributes: content.style === undefined ? {} : { style: content.style } }).range(
                content.from,
                content.to,
              ),
            ]
          : []),
        ...content.code.filter((range) => range.from < range.to).map((range) => codeMark.range(range.from, range.to)),
      ];
    });
    return Decoration.set([...widgets, ...contents, ...blockLineDecorations(state)], true);
  });
}

function blockLineDecorations(state: EditorState): Range<Decoration>[] {
  if (state.field(sourceModeField)) {
    return [];
  }
  const lines = new Map<number, EditorBlockLine>();
  for (const preview of state.field(previewsField)) {
    const lineStart = state.doc.lineAt(preview.from).from;
    if (preview.line !== undefined && !lines.has(lineStart)) {
      lines.set(lineStart, preview.line);
    }
  }
  return [...lines].map(([lineStart, line]) => Decoration.line({ class: "cm-block-line", attributes: lineAttributes(line) }).range(lineStart));
}

function lineAttributes({ indent, marker }: EditorBlockLine): Record<string, string> {
  const style = `--block-indent: ${indent}`;
  switch (marker?.kind) {
    case undefined:
      return { style };
    case "text":
      return { style, "data-marker": marker.text };
    case "icon":
      return { style: `${style}; --block-marker-icon: ${marker.image}`, "data-marker-icon": "" };
  }
}

const atomicContentParts = EditorView.atomicRanges.of((view) =>
  RangeSet.of(
    editedContents(view.state).flatMap((preview) => hiddenRanges(preview).map((range) => hiddenSource.range(range.from, range.to))),
    true,
  ),
);

function snappedIntoContent(previews: readonly EditorPreview[], head: number, previousHead: number) {
  for (const { from, to, content } of previews) {
    if (content === undefined) {
      continue;
    }
    const forward = head >= previousHead;
    if ((from < head && head < content.from) || (head === to && previousHead === from)) {
      return forward ? content.from : from;
    }
    if ((content.to < head && head < to) || (head === from && previousHead === to)) {
      return forward ? to : content.to;
    }
  }
  return undefined;
}

const caretIntoContent = EditorState.transactionFilter.of((transaction) => {
  const { selection } = transaction;
  if (selection === undefined || transaction.docChanged || transaction.startState.field(sourceModeField)) {
    return transaction;
  }
  const { main } = selection;
  const previous = transaction.startState.selection.main;
  if (!main.empty) {
    return transaction;
  }
  const head = snappedIntoContent(transaction.startState.field(previewsField), main.head, previous.head);
  return head === undefined || head === main.head ? transaction : [transaction, { selection: EditorSelection.cursor(head), sequential: true }];
});

const escapedQuotes = EditorView.inputHandler.of((view, from, to, text) => {
  if (!/["\\]/.test(text)) {
    return false;
  }
  const inContent = editedContents(view.state).some(
    ({ content }) => content.from <= from && to <= content.to && !content.code.some((range) => range.from < from && from < range.to),
  );
  if (!inContent) {
    return false;
  }
  const insert = text.replace(/["\\]/g, (char) => `\\${char}`);
  view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: "input.type" });
  return true;
});

function selectedPreviewDecorations() {
  return Prec.low(
    EditorView.decorations.compute([previewsField, focusedField, sourceModeField, "selection"], (state) => {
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
    sourceModeField,
    EditorView.focusChangeEffect.of((_state, focusing) => setFocused.of(focusing)),
    previewDecorations(previewMount),
    selectedPreviewDecorations(),
    atomicContentParts,
    caretIntoContent,
    escapedQuotes,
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
