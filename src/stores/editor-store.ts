import { defineStore } from "pinia";
import { computed, reactive, ref } from "vue";

import type { SheetElement } from "@/model/elements";
import { useSheetStore } from "@/stores/sheet-store";

export type EditorMode = "design" | "fill";

export const ZOOM_LEVELS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4] as const;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;

const MILLIMETERS_TO_PIXELS = 96 / 25.4;
const POINTS_TO_PIXELS = 96 / 72;
const READABLE_FONT_SIZE = 16;
const MIN_COMFORTABLE_FONT_SIZE = 12;
const ZOOM_TOLERANCE = 0.001;

interface ZoomState {
  mode: "fit" | "manual";
  manualZoom: number;
}

export const useEditorStore = defineStore("editor", () => {
  const sheetStore = useSheetStore();

  const mode = ref<EditorMode>("design");

  const zoomMode = ref<ZoomState["mode"]>("fit");
  const manualZoom = ref(1);
  const viewportWidth = ref(0);
  let zoomBeforeEditing: ZoomState | undefined;

  const pageWidthInPixels = computed(() => sheetStore.sheet.layout.page.width * MILLIMETERS_TO_PIXELS);
  const fitZoom = computed(() => (viewportWidth.value > 0 ? clampZoom(Math.min(1, viewportWidth.value / pageWidthInPixels.value)) : 1));
  const zoom = computed(() => (zoomMode.value === "fit" ? fitZoom.value : manualZoom.value));
  const isFitWidth = computed(() => zoomMode.value === "fit");

  const drafts = reactive(new Map<string, string>());
  const activeEditingId = ref<string | null>(null);

  function setMode(next: EditorMode) {
    mode.value = next;
  }

  function setViewportWidth(width: number) {
    viewportWidth.value = width;
  }

  function setZoom(value: number) {
    zoomMode.value = "manual";
    manualZoom.value = clampZoom(value);
  }

  function zoomIn() {
    setZoom(ZOOM_LEVELS.find((level) => level > zoom.value + ZOOM_TOLERANCE) ?? MAX_ZOOM);
  }

  function zoomOut() {
    setZoom(ZOOM_LEVELS.findLast((level) => level < zoom.value - ZOOM_TOLERANCE) ?? MIN_ZOOM);
  }

  function fitWidth() {
    zoomMode.value = "fit";
  }

  function isEditing(elementId: string) {
    return drafts.has(elementId);
  }

  function draftOf(elementId: string) {
    return drafts.get(elementId) ?? storedText(elementId);
  }

  function isDirty(elementId: string) {
    return drafts.has(elementId) && drafts.get(elementId) !== storedText(elementId);
  }

  function startEditing(element: SheetElement) {
    if (!drafts.has(element.id)) {
      drafts.set(element.id, storedText(element.id));
    }
    activeEditingId.value = element.id;
    zoomToReadableSize(element);
  }

  function updateDraft(elementId: string, text: string) {
    drafts.set(elementId, text);
  }

  function saveEditing(elementId: string) {
    const draft = drafts.get(elementId);
    if (draft !== undefined) {
      sheetStore.setValue(elementId, draft);
    }
    finishEditing(elementId);
  }

  function discardEditing(elementId: string) {
    finishEditing(elementId);
  }

  function finishEditingIfUnchanged(elementId: string) {
    if (drafts.has(elementId) && !isDirty(elementId)) {
      finishEditing(elementId);
    }
  }

  function activateEditing(elementId: string) {
    if (drafts.has(elementId)) {
      activeEditingId.value = elementId;
    }
  }

  function finishEditing(elementId: string) {
    drafts.delete(elementId);
    if (activeEditingId.value === elementId) {
      activeEditingId.value = [...drafts.keys()].at(-1) ?? null;
    }
    if (drafts.size === 0 && zoomBeforeEditing !== undefined) {
      zoomMode.value = zoomBeforeEditing.mode;
      manualZoom.value = zoomBeforeEditing.manualZoom;
      zoomBeforeEditing = undefined;
    }
  }

  function zoomToReadableSize(element: SheetElement) {
    if (!("style" in element) || viewportWidth.value === 0) {
      return;
    }
    const fontSizeInPixels = element.style.fontSize * POINTS_TO_PIXELS;
    if (fontSizeInPixels * zoom.value >= MIN_COMFORTABLE_FONT_SIZE) {
      return;
    }
    const elementWidthInPixels = element.w * sheetStore.sheet.layout.grid.cellSize * MILLIMETERS_TO_PIXELS;
    const target = clampZoom(Math.min(READABLE_FONT_SIZE / fontSizeInPixels, viewportWidth.value / elementWidthInPixels));
    if (target <= zoom.value + ZOOM_TOLERANCE) {
      return;
    }
    zoomBeforeEditing ??= { mode: zoomMode.value, manualZoom: manualZoom.value };
    setZoom(target);
  }

  function storedText(elementId: string) {
    const value = sheetStore.values[elementId];
    return typeof value === "string" ? value : "";
  }

  return {
    mode,
    zoom,
    isFitWidth,
    viewportWidth,
    setMode,
    setViewportWidth,
    setZoom,
    zoomIn,
    zoomOut,
    fitWidth,
    activeEditingId,
    isEditing,
    isDirty,
    draftOf,
    startEditing,
    activateEditing,
    updateDraft,
    saveEditing,
    discardEditing,
    finishEditingIfUnchanged,
  };
});

function clampZoom(value: number) {
  return Math.min(Math.max(value, MIN_ZOOM), MAX_ZOOM);
}
