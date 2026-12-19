import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
import { z } from "zod";

import { clamp } from "@/model/clamp";
import type { ElementOfType, SheetElement } from "@/model/elements";
import type { SheetValue } from "@/model/sheet";
import type { Span, Value } from "@/script";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore, type TableCellPlace } from "@/stores/sheet-store";

const editorModeSchema = z.enum(["design", "fill"]);

export type EditorMode = z.infer<typeof editorModeSchema>;

export type EditableElement = ElementOfType<"textarea">;

export const ZOOM_LEVELS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4] as const;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;

const MILLIMETERS_TO_PIXELS = 96 / 25.4;
const POINTS_TO_PIXELS = 96 / 72;
const READABLE_FONT_SIZE = 16;
const MIN_COMFORTABLE_FONT_SIZE = 12;
const ZOOM_TOLERANCE = 0.001;

export const useEditorStore = defineStore(
  "editor",
  () => {
    const sheetStore = useSheetStore();
    const history = useHistoryStore();
    const script = useScriptStore();

    const mode = ref<EditorMode>("design");

    const zoom = ref(1);
    const viewportWidth = ref(0);
    let zoomBeforeEditing: number | undefined;

    const pageWidthInPixels = computed(() => sheetStore.sheet.layout.page.width * MILLIMETERS_TO_PIXELS);
    const widthFittingZoom = computed(() => (viewportWidth.value > 0 ? viewportWidth.value / pageWidthInPixels.value : 1));
    const baseZoom = computed(() => Math.min(1, widthFittingZoom.value));
    const renderedZoom = computed(() => baseZoom.value * zoom.value);

    const editing = ref<{ elementId: string; caret?: number } | null>(null);
    const openProblems = ref<string | null>(null);

    watch(
      () => sheetStore.sheet,
      () => {
        zoomBeforeEditing = undefined;
        openProblems.value = null;
        resetZoom();
      },
    );

    function toggleProblems(elementId: string) {
      openProblems.value = openProblems.value === elementId ? null : elementId;
    }

    function closeProblems() {
      openProblems.value = null;
    }

    function sanitize() {
      mode.value = editorModeSchema.catch("design").parse(mode.value);
    }

    function setMode(next: EditorMode) {
      finishEditing();
      mode.value = next;
    }

    function setViewportWidth(width: number) {
      viewportWidth.value = width;
    }

    function setZoom(value: number) {
      zoom.value = clampZoom(value);
    }

    function zoomIn() {
      setZoom(ZOOM_LEVELS.find((level) => level > zoom.value + ZOOM_TOLERANCE) ?? MAX_ZOOM);
    }

    function zoomOut() {
      setZoom(ZOOM_LEVELS.findLast((level) => level < zoom.value - ZOOM_TOLERANCE) ?? MIN_ZOOM);
    }

    function resetZoom() {
      setZoom(1);
    }

    function fitWidth() {
      setZoom(widthFittingZoom.value / baseZoom.value);
    }

    function isEditing(elementId: string) {
      return editing.value?.elementId === elementId;
    }

    function startEditing(element: EditableElement, caret?: number) {
      if (isEditing(element.id)) {
        return;
      }
      finishEditing();
      editing.value = { elementId: element.id, caret };
      zoomToReadableSize(element);
    }

    function caretOf(elementId: string) {
      return editing.value?.elementId === elementId ? editing.value.caret : undefined;
    }

    function updateDraft(text: string) {
      if (editing.value !== null && text !== storedText(editing.value.elementId)) {
        sheetStore.setValue(editing.value.elementId, text);
      }
    }

    function finishEditing() {
      if (editing.value === null) {
        return;
      }
      history.commit();
      editing.value = null;
      restoreZoomBeforeEditing();
    }

    function setValue(elementId: string, value: SheetValue) {
      sheetStore.setValue(elementId, value);
      history.commit();
    }

    function replaceInValue(elementId: string, span: Span, value: Value) {
      sheetStore.replaceInValue(elementId, span, value);
      history.commit();
    }

    function previewValue(elementId: string, value: SheetValue) {
      sheetStore.setValue(elementId, value);
    }

    function previewInValue(elementId: string, span: Span, value: Value) {
      sheetStore.replaceInValue(elementId, span, value);
    }

    function replaceInTableCell(place: TableCellPlace, span: Span, value: Value) {
      sheetStore.replaceInTableCell(place, span, value);
      history.commit();
    }

    function previewInTableCell(place: TableCellPlace, span: Span, value: Value) {
      sheetStore.replaceInTableCell(place, span, value);
    }

    function discardPreview() {
      history.revert();
    }

    function renameSheet(name: string) {
      sheetStore.rename(name);
      history.commit();
    }

    function restoreZoomBeforeEditing() {
      if (zoomBeforeEditing !== undefined) {
        setZoom(zoomBeforeEditing);
        zoomBeforeEditing = undefined;
      }
    }

    function zoomToReadableSize(element: SheetElement) {
      if (viewportWidth.value === 0) {
        return;
      }
      const fontSizeInPixels = script.elementStyleOf(element).fontSize * POINTS_TO_PIXELS;
      if (fontSizeInPixels * renderedZoom.value >= MIN_COMFORTABLE_FONT_SIZE) {
        return;
      }
      const elementWidthInPixels = element.w * sheetStore.sheet.layout.grid.cellSize * MILLIMETERS_TO_PIXELS;
      const targetRenderedZoom = Math.min(READABLE_FONT_SIZE / fontSizeInPixels, viewportWidth.value / elementWidthInPixels);
      const target = clampZoom(targetRenderedZoom / baseZoom.value);
      if (target <= zoom.value + ZOOM_TOLERANCE) {
        return;
      }
      zoomBeforeEditing ??= zoom.value;
      setZoom(target);
    }

    function storedText(elementId: string) {
      const value = sheetStore.values[elementId];
      return typeof value === "string" ? value : "";
    }

    return {
      mode,
      zoom,
      renderedZoom,
      viewportWidth,
      setMode,
      setViewportWidth,
      setZoom,
      zoomIn,
      zoomOut,
      resetZoom,
      fitWidth,
      isEditing,
      startEditing,
      caretOf,
      updateDraft,
      finishEditing,
      setValue,
      replaceInValue,
      previewValue,
      previewInValue,
      replaceInTableCell,
      previewInTableCell,
      discardPreview,
      renameSheet,
      openProblems,
      toggleProblems,
      closeProblems,
      sanitize,
    };
  },
  {
    persist: {
      pick: ["mode"],
      afterHydrate: ({ store }) => store.sanitize(),
    },
  },
);

function clampZoom(value: number) {
  return clamp(value, MIN_ZOOM, MAX_ZOOM);
}
