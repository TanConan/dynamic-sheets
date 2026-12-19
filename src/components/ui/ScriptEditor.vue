<script lang="ts" setup>
import { history, historyKeymap, defaultKeymap } from "@codemirror/commands";
import { Compartment, EditorState, Prec, Transaction, type Extension } from "@codemirror/state";
import { drawSelection, EditorView, keymap, type ViewUpdate } from "@codemirror/view";
import { getCurrentInstance, onBeforeUnmount, onMounted, render, useTemplateRef, watch, type VNode } from "vue";

import {
  codeEditingKeys,
  livePreview,
  setMarks,
  setPreviews,
  setSourceMode,
  singleLine,
  type EditorMark,
  type EditorPreview,
  type PreviewMount,
  type SourceItems,
} from "@/components/ui/script-editor-extensions";
import type { TemplateTarget } from "@/composables/template-target";

export interface ScriptEdit {
  typed: string | null;
  deleting: boolean;
}

const props = withDefaults(
  defineProps<{
    multiline?: boolean;
    code?: boolean;
    codeKeys?: boolean;
    marks?: SourceItems<EditorMark>;
    previews?: SourceItems<EditorPreview>;
    renderPreview?: (preview: EditorPreview) => VNode | undefined;
    keyHandler?: (event: KeyboardEvent) => boolean;
    controlAttrs?: Record<string, string | boolean | undefined>;
    sourceMode?: boolean;
  }>(),
  {
    multiline: false,
    code: false,
    codeKeys: false,
    marks: undefined,
    previews: undefined,
    renderPreview: undefined,
    keyHandler: undefined,
    controlAttrs: undefined,
    sourceMode: false,
  },
);

const model = defineModel<string>({ required: true });

const emit = defineEmits<{
  edit: [edit: ScriptEdit];
  selectionMove: [];
  blur: [];
}>();

const root = useTemplateRef("root");
const appContext = getCurrentInstance()?.appContext ?? null;
const attributes = new Compartment();
let view: EditorView | undefined;

const previewMount: PreviewMount = {
  mount(container, preview) {
    const vnode = props.renderPreview?.(preview);
    if (vnode !== undefined) {
      vnode.appContext = appContext;
      render(vnode, container);
    }
  },
  unmount(container) {
    render(null, container);
  },
};

const theme = EditorView.theme({
  "&": { color: "inherit", fontSize: "inherit" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "inherit", lineHeight: "inherit", overflowX: "auto" },
  ".cm-content": { caretColor: "currentColor", fontFamily: "inherit" },
  ".cm-line": { padding: "0" },
});

function contentAttributes(): Record<string, string> {
  const entries = Object.entries(props.controlAttrs ?? {}).flatMap(([name, value]): [string, string][] =>
    value === undefined || value === false ? [] : [[name, value === true ? "" : value]],
  );
  return { spellcheck: "false", autocapitalize: "off", autocorrect: "off", translate: "no", ...Object.fromEntries(entries) };
}

function typedText(transaction: Transaction) {
  let inserted = "";
  transaction.changes.iterChanges((_fromA, _toA, _fromB, _toB, text) => {
    inserted += text.toString();
  });
  return inserted === "" ? null : inserted.slice(-1);
}

function handleUpdate(update: ViewUpdate) {
  if (update.docChanged) {
    model.value = update.state.doc.toString();
    const transaction = update.transactions.find((candidate) => candidate.isUserEvent("input") || candidate.isUserEvent("delete"));
    if (transaction !== undefined && !transaction.isUserEvent("input.complete")) {
      emit("edit", { typed: typedText(transaction), deleting: transaction.isUserEvent("delete") });
    }
  }
  if (
    update.selectionSet ||
    update.focusChanged ||
    update.docChanged ||
    update.geometryChanged ||
    update.transactions.some((transaction) => transaction.effects.length > 0)
  ) {
    emit("selectionMove");
  }
  if (update.focusChanged && !update.view.hasFocus) {
    emit("blur");
  }
}

function extensions(): Extension[] {
  return [
    Prec.highest(EditorView.domEventHandlers({ keydown: (event) => props.keyHandler?.(event) ?? false })),
    EditorView.domEventObservers({ scroll: () => emit("selectionMove") }),
    history(),
    drawSelection({ drawRangeCursor: false }),
    ...(props.codeKeys ? [codeEditingKeys()] : []),
    ...(props.multiline ? [EditorView.lineWrapping] : [singleLine()]),
    keymap.of([...historyKeymap, ...defaultKeymap]),
    livePreview(previewMount),
    attributes.of(EditorView.contentAttributes.of(contentAttributes())),
    EditorView.updateListener.of(handleUpdate),
    theme,
  ];
}

function applySourceItems() {
  if (view === undefined) {
    return;
  }
  const source = view.state.doc.toString();
  const effects = [
    ...(props.marks?.source === source ? [setMarks.of(props.marks.items)] : []),
    ...(props.previews?.source === source ? [setPreviews.of(props.previews.items)] : []),
  ];
  if (effects.length > 0) {
    view.dispatch({ effects });
  }
}

onMounted(() => {
  if (root.value === null) {
    return;
  }
  view = new EditorView({ parent: root.value, state: EditorState.create({ doc: model.value, extensions: extensions() }) });
  view.dispatch({ effects: setSourceMode.of(props.sourceMode) });
  applySourceItems();
});

onBeforeUnmount(() => {
  view?.destroy();
  view = undefined;
});

watch(model, (value) => {
  if (view !== undefined && value !== view.state.doc.toString()) {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value }, annotations: Transaction.addToHistory.of(false) });
  }
});

watch(() => [props.marks, props.previews], applySourceItems, { flush: "post" });

watch(
  () => props.sourceMode,
  (sourceMode) => view?.dispatch({ effects: setSourceMode.of(sourceMode) }),
);

watch(
  () => JSON.stringify(contentAttributes()),
  () => view?.dispatch({ effects: attributes.reconfigure(EditorView.contentAttributes.of(contentAttributes())) }),
);

function selectionRect(from: number, to: number): DOMRect | undefined {
  const start = view?.coordsAtPos(from, 1);
  const end = from === to ? start : view?.coordsAtPos(to, -1);
  if (start === null || start === undefined || end === null || end === undefined) {
    return undefined;
  }
  const left = Math.min(start.left, end.left);
  const top = Math.min(start.top, end.top);
  return new DOMRect(left, top, Math.max(start.right, end.right) - left, Math.max(start.bottom, end.bottom) - top);
}

function target(): TemplateTarget | undefined {
  const current = view;
  if (current === undefined) {
    return undefined;
  }
  const main = () => current.state.selection.main;
  const fallbackRect = () => current.contentDOM.getBoundingClientRect();
  return {
    element: current.contentDOM,
    text: () => current.state.doc.toString(),
    caret: () => (current.hasFocus && main().empty ? main().head : undefined),
    selection: () => (current.hasFocus ? { start: main().from, end: main().to } : undefined),
    replace(from, to, text, caret) {
      current.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + caret }, userEvent: "input.complete", scrollIntoView: true });
    },
    select({ start, end }) {
      current.dispatch({ selection: { anchor: start, head: end }, scrollIntoView: true });
    },
    caretRect: () => selectionRect(main().head, main().head) ?? fallbackRect(),
  };
}

function offsetAt(point: { x: number; y: number }) {
  return view?.posAtCoords(point) ?? undefined;
}

function focus(selection?: { start: number; end: number }) {
  if (view === undefined) {
    return;
  }
  view.focus();
  if (selection !== undefined) {
    const length = view.state.doc.length;
    view.dispatch({ selection: { anchor: Math.min(selection.start, length), head: Math.min(selection.end, length) }, scrollIntoView: true });
  }
}

defineExpose({ target, focus, offsetAt });
</script>

<template>
  <div ref="root" class="script-editor" :class="{ 'script-editor--code': code, 'script-editor--multiline': multiline, 'script-editor--source': sourceMode }" />
</template>

<style lang="scss" scoped>
// A code editor (CodeMirror) for templates, expressions and function bodies. It has no frame of its own – the field or
// the sheet element around it draws one. Rendered expressions (`.cm-preview`) are tinted in `--script-editor-accent`
// (the UI's primary color by default; the sheet editor sets the sheet's), like the source of an expression that shows
// its source because the cursor is in it. Code in running text gets `line-height: 0`, so its different line metrics never
// make a line taller.
//
// Custom properties a parent may set:
// - `--script-editor-accent`: the color of rendered and opened expressions.
// - `--script-editor-padding`: the space around the text, inside the editor, so a click on it still places the cursor.
// - `--script-editor-min-height` and `--script-editor-max-height`: the editor grows with its text between both and
//   scrolls beyond; without a max height it fills the height of its parent.
.script-editor {
  min-width: 0;
  height: 100%;
  cursor: text;

  :deep(.cm-editor) {
    height: 100%;
    min-height: var(--script-editor-min-height, 0);
    max-height: var(--script-editor-max-height, none);
  }

  :deep(.cm-content) {
    padding: var(--script-editor-padding, 0);
  }

  :deep(.cm-mark-code),
  :deep(.cm-mark-error) {
    font-family: var(--font-family-mono);
    font-size: 0.9em;
    line-height: 0;
  }

  // The text of a string value being edited: its wrapper (`${"` and `"; style: …}`) is hidden and the text is drawn in
  // the value's style, tinted like a rendered expression. The code inside the text stays code.
  :deep(.cm-preview-content) {
    border-radius: 0.15em;
    background: color-mix(in oklch, var(--script-editor-accent, var(--color-primary)) 8%, transparent);
  }

  // A line holding a block value is indented like the block; a list item shows its marker in the last indent cell.
  :deep(.cm-block-line) {
    position: relative;
    padding-inline-start: calc(var(--block-indent) * var(--cell-size, 1.4em));
  }

  :deep(.cm-block-line[data-marker]::before) {
    position: absolute;
    inset-inline-start: 0;
    width: calc(var(--block-indent) * var(--cell-size, 1.4em) - 0.35em);
    content: attr(data-marker);
    font-variant-numeric: tabular-nums;
    text-align: end;
    pointer-events: none;
  }

  // An icon marker hangs at the same place, drawn like an icon in running text (a mask in the text color, 1em, centered
  // on the height of capital letters). It sits in the line's flow so it can take that alignment; its margins cancel
  // its width, so the text does not move.
  :deep(.cm-block-line[data-marker-icon]::before) {
    display: inline-block;
    width: 1em;
    aspect-ratio: 1;
    margin-inline: -1.45em 0.45em;
    background: currentColor;
    content: "";
    mask: var(--block-marker-icon) center / contain no-repeat;
    vertical-align: calc((1cap - 1em) / 2);
    pointer-events: none;
  }

  :deep(.cm-mark-code) {
    border-radius: 0.15em;
    background: color-mix(in oklch, var(--script-editor-accent, var(--color-primary)) 12%, transparent);
    color: var(--script-editor-accent, var(--color-primary));
  }

  :deep(.cm-mark-error) {
    background: color-mix(in oklch, var(--color-danger) 14%, transparent);
    color: var(--color-danger);
  }

  :deep(.cm-preview) {
    border-radius: 0.15em;
    background: color-mix(in oklch, var(--script-editor-accent, var(--color-primary)) 12%, transparent);
    cursor: text;
  }

  // The editor draws the selection itself (`drawSelection`): bands as high as the text, behind it. Its bands leave out
  // rendered expressions, so one inside the selection draws the same band over its content – its box has the height of
  // the text, so both line up into one band, and parts with a fill of their own (tags, controls) are tinted too.
  :deep(.cm-editor.cm-focused .cm-scroller > .cm-selectionLayer .cm-selectionBackground),
  :deep(.cm-editor.cm-focused .cm-preview-selected .cm-preview:not(.cm-preview--empty)::after) {
    background: color-mix(in oklch, var(--script-editor-accent, var(--color-primary)) 28%, transparent);
  }

  :deep(.cm-editor.cm-focused .cm-preview-selected .cm-preview:not(.cm-preview--empty)) {
    position: relative;
    border-radius: 0;
    background: none;

    &::after {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
  }

  :deep(.cm-editor:not(.cm-focused) .cm-selectionLayer) {
    display: none;
  }

  // The drawn cursor starts at its position instead of straddling it, like the native caret: at the start of a line it
  // would otherwise stick out of the scroller, which clips it away.
  :deep(.cm-cursor) {
    margin-left: 0;
    border-left-color: currentColor;
  }

  :deep(.cm-preview--empty) {
    display: inline-block;
    width: 0.6em;
    height: 1cap;
    background: color-mix(in oklch, var(--script-editor-accent, var(--color-primary)) 30%, transparent);
  }
}

// In source mode a string value shows all of its source, as code like every other expression.
.script-editor--source :deep(.cm-mark-wrapper) {
  border-radius: 0.15em;
  background: color-mix(in oklch, var(--script-editor-accent, var(--color-primary)) 12%, transparent);
  color: var(--script-editor-accent, var(--color-primary));
  font-family: var(--font-family-mono);
  font-size: 0.9em;
  line-height: 0;
}

// In code (expressions and function bodies) every character is in the monospace font; the marks only color it.
.script-editor--code {
  font-family: var(--font-family-mono);

  :deep(.cm-mark-code),
  :deep(.cm-mark-error) {
    font-size: inherit;
    line-height: inherit;
  }

  :deep(.cm-mark-code) {
    background: none;
  }

  :deep(.cm-mark-error) {
    background: none;
    color: inherit;
    text-decoration: wavy underline var(--color-danger);
    text-decoration-skip-ink: none;
  }

  :deep(.cm-content) {
    tab-size: 2;
  }
}

.script-editor :deep(.cm-mark-keyword) {
  color: var(--color-code-keyword);
}

.script-editor :deep(.cm-mark-sheet) {
  color: var(--color-code-sheet);
}

.script-editor :deep(.cm-mark-string) {
  color: var(--color-code-string);
}

.script-editor :deep(.cm-mark-number) {
  color: var(--color-code-number);
}

.script-editor :deep(.cm-mark-comment) {
  color: var(--color-code-comment);
}
</style>
