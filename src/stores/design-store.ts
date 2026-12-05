import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";

import type { CopiedElements } from "@/model/clipboard";
import {
  byZ,
  defaultElementSizes,
  isChoiceElement,
  isNamedElement,
  isNameOptional,
  optionKeyProblem,
  type ElementType,
  type NamedElement,
  topZ,
  type SheetElement,
} from "@/model/elements";
import { clampDelta, findFreeSpot, rectContains, resizeRect, type Position, type Rect, type ResizeHandle } from "@/model/layout";
import type { Page } from "@/model/sheet";
import { isReservedName, isValidIdentifier, scriptError, type ScriptError } from "@/script";
import { useEditorStore } from "@/stores/editor-store";
import { useHistoryStore } from "@/stores/history-store";
import { useResourcePasteStore } from "@/stores/resource-paste-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export type Gesture =
  | { kind: "move"; pageId: string; fromPageId: string; elementIds: string[]; delta: Position; pointer: Position }
  | { kind: "resize"; pageId: string; elementId: string; handle: ResizeHandle; delta: Position; pointer: Position };

export type NameProblem = "required" | ScriptError;

export interface PageArea {
  pageId: string;
  area: Rect;
}

export interface PageCell {
  pageId: string;
  position: Position;
}

export type PasteTarget = ({ kind: "cell" } & PageCell) | { kind: "view"; areas: readonly PageArea[] };

export const useDesignStore = defineStore("design", () => {
  const sheetStore = useSheetStore();
  const editor = useEditorStore();
  const script = useScriptStore();
  const history = useHistoryStore();
  const resourcePaste = useResourcePasteStore();

  const selectedIds = ref<string[]>([]);
  const gesture = ref<Gesture | null>(null);

  const selectedElements = computed(() => selectedIds.value.flatMap((id) => sheetStore.findElement(id) ?? []));
  const singleSelection = computed(() => (selectedElements.value.length === 1 ? selectedElements.value[0] : undefined));

  const moving = computed(() => {
    const current = gesture.value;
    return current?.kind === "move" ? current.elementIds.flatMap((id) => sheetStore.findElement(id) ?? []) : [];
  });

  const moveOffset = computed(() => {
    const current = gesture.value;
    return current?.kind === "move" ? clampDelta(moving.value, current.delta, sheetStore.grid) : { x: 0, y: 0 };
  });

  const transfer = computed(() => {
    const current = gesture.value;
    if (current?.kind !== "move" || current.pageId === current.fromPageId) {
      return undefined;
    }
    const arriving = byZ(moving.value);
    const ids = new Set(arriving.map((element) => element.id));
    const staying = sheetStore.findPage(current.pageId)?.elements.filter((element) => !ids.has(element.id)) ?? [];
    const top = topZ(staying);
    return { pageId: current.pageId, ids, arriving, layers: new Map(arriving.map((element, index) => [element.id, top + 1 + index])) };
  });

  watch(
    () => sheetStore.elements.map((element) => element.id),
    (ids) => {
      const existing = new Set(ids);
      selectedIds.value = selectedIds.value.filter((id) => existing.has(id));
    },
  );
  watch(() => sheetStore.sheet, clearSelection);
  watch(
    () => editor.mode,
    () => {
      cancelGesture();
      clearSelection();
    },
  );

  function isSelected(elementId: string) {
    return selectedIds.value.includes(elementId);
  }

  function select(elementId: string) {
    selectedIds.value = [elementId];
  }

  function toggle(elementId: string) {
    selectedIds.value = isSelected(elementId) ? selectedIds.value.filter((id) => id !== elementId) : [...selectedIds.value, elementId];
  }

  function setSelection(elementIds: readonly string[]) {
    selectedIds.value = [...new Set(elementIds)];
  }

  function clearSelection() {
    selectedIds.value = [];
  }

  function startMove(pageId: string, pointer: Position) {
    if (selectedIds.value.length > 0) {
      gesture.value = { kind: "move", pageId, fromPageId: pageId, elementIds: [...selectedIds.value], delta: { x: 0, y: 0 }, pointer };
    }
  }

  function startResize(elementId: string, handle: ResizeHandle, pageId: string, pointer: Position) {
    select(elementId);
    gesture.value = { kind: "resize", pageId, elementId, handle, delta: { x: 0, y: 0 }, pointer };
  }

  function updateGesture(delta: Position, pointer: Position, pageId?: string) {
    const current = gesture.value;
    if (current === null) {
      return;
    }
    current.delta = delta;
    current.pointer = pointer;
    if (current.kind === "move" && pageId !== undefined) {
      current.pageId = pageId;
    }
  }

  function finishGesture() {
    const current = gesture.value;
    gesture.value = null;
    if (current?.kind === "move") {
      sheetStore.moveElements(current.elementIds, current.delta, current.pageId === current.fromPageId ? undefined : current.pageId);
      history.commit(moveKey(current.elementIds));
    } else if (current?.kind === "resize") {
      const element = sheetStore.findElement(current.elementId);
      if (element !== undefined) {
        sheetStore.resizeElement(element.id, resizeRect(element, current.handle, current.delta, sheetStore.grid));
      }
      history.commit(`resize:${current.elementId}`);
    }
  }

  function moveKey(elementIds: readonly string[]) {
    return `move:${elementIds.toSorted().join(",")}`;
  }

  function cancelGesture() {
    gesture.value = null;
  }

  function rectOf(element: SheetElement): Rect {
    const current = gesture.value;
    if (current?.kind === "move" && current.elementIds.includes(element.id)) {
      return { x: element.x + moveOffset.value.x, y: element.y + moveOffset.value.y, w: element.w, h: element.h };
    }
    if (current?.kind === "resize" && current.elementId === element.id) {
      return resizeRect(element, current.handle, current.delta, sheetStore.grid);
    }
    return element;
  }

  function elementsShownOn(page: Page): readonly SheetElement[] {
    const moved = transfer.value;
    if (moved === undefined) {
      return page.elements;
    }
    const staying = page.elements.filter((element) => !moved.ids.has(element.id));
    return moved.pageId === page.id ? [...staying, ...moved.arriving] : staying;
  }

  function layerOf(element: SheetElement) {
    return transfer.value?.layers.get(element.id) ?? element.z;
  }

  function moveSelection(delta: Position) {
    sheetStore.moveElements(selectedIds.value, delta);
    history.commit(moveKey(selectedIds.value));
  }

  function removeSelection() {
    removeElements(selectedIds.value);
  }

  function removeElements(elementIds: readonly string[]) {
    sheetStore.removeElements(elementIds);
    history.commit();
  }

  function duplicateSelection() {
    setSelection(sheetStore.duplicateElements(selectedIds.value, variableNames()));
    history.commit();
  }

  function paste(copied: CopiedElements, target: PasteTarget) {
    const placement = pastePlacement(copied.elements, target);
    if (placement === undefined) {
      return;
    }
    setSelection(sheetStore.pasteElements(placement.pageId, copied, placement.position, variableNames()));
    if (!resourcePaste.start(copied.resources)) {
      history.commit();
    }
  }

  function pastePlacement(elements: readonly SheetElement[], target: PasteTarget): { pageId: string; position?: Position } | undefined {
    if (target.kind === "cell") {
      return target;
    }
    const visible = target.areas.reduce<PageArea | undefined>(
      (largest, candidate) => (largest === undefined || candidate.area.w * candidate.area.h > largest.area.w * largest.area.h ? candidate : largest),
      undefined,
    );
    if (visible === undefined) {
      const pageId = sheetStore.pages[0]?.id;
      return pageId === undefined ? undefined : { pageId };
    }
    const { area } = visible;
    const fitsInView = elements.every((element) => rectContains(area, element));
    return fitsInView ? { pageId: visible.pageId } : { pageId: visible.pageId, position: { x: area.x, y: area.y } };
  }

  function variableNames() {
    return script.variables.map((variable) => variable.name);
  }

  function bringSelectionToFront() {
    sheetStore.bringToFront(selectedIds.value);
    history.commit();
  }

  function sendSelectionToBack() {
    sheetStore.sendToBack(selectedIds.value);
    history.commit();
  }

  function addElement(type: ElementType, pageId: string, position: Position) {
    const element = sheetStore.addElement(pageId, type, position);
    if (element !== undefined) {
      select(element.id);
    }
    return element;
  }

  function addElementInAreas(type: ElementType, areas: readonly PageArea[]) {
    const size = defaultElementSizes[type];
    for (const { pageId, area } of areas) {
      const occupied = sheetStore.findPage(pageId)?.elements ?? [];
      const position = findFreeSpot(size, occupied, area);
      if (position !== undefined) {
        return addElement(type, pageId, position);
      }
    }
    const [fallback] = areas;
    const pageId = fallback?.pageId ?? sheetStore.pages[0]?.id;
    return pageId === undefined ? undefined : addElement(type, pageId, fallback === undefined ? { x: 0, y: 0 } : fallback.area);
  }

  function addLabelFor(elementId: string) {
    const label = sheetStore.addLabelFor(elementId);
    if (label !== undefined) {
      select(label.id);
    }
    return label;
  }

  function nameProblem(element: NamedElement, name: string): NameProblem | undefined {
    if (name === "") {
      return isNameOptional(element) ? undefined : "required";
    }
    if (!isValidIdentifier(name)) {
      return scriptError("invalidName", { name });
    }
    if (isReservedName(name)) {
      return scriptError("reservedName", { name });
    }
    return script.isNameTakenByOthers(name, element.id) ? scriptError("duplicateDeclaration", { name }) : undefined;
  }

  function renameVariable(elementId: string, name: string) {
    const element = sheetStore.findElement(elementId);
    if (element === undefined || !isNamedElement(element) || element.name === name || nameProblem(element, name) !== undefined) {
      return;
    }
    const previous = element.name;
    const updateReferences = previous !== "" && name !== "" && script.isUniquelyDefined(previous);
    sheetStore.updateElement(elementId, { name });
    if (updateReferences) {
      sheetStore.renameReferences({ kind: "variable", from: previous, to: name });
    }
  }

  function renameOptionKey(elementId: string, optionId: string, key: string) {
    const element = sheetStore.findElement(elementId);
    if (element === undefined || !isChoiceElement(element)) {
      return;
    }
    const option = element.options.find((candidate) => candidate.id === optionId);
    if (option === undefined || option.key === key || optionKeyProblem(element.options, optionId, key) !== undefined) {
      return;
    }
    const previous = option.key;
    const updateReferences = element.name !== "" && script.isUniquelyDefined(element.name);
    sheetStore.setOptionKey(elementId, optionId, key);
    if (updateReferences) {
      sheetStore.renameReferences({ kind: "choice-key", variable: element.name, from: previous, to: key });
    }
  }

  return {
    selectedIds,
    selectedElements,
    singleSelection,
    gesture,
    isSelected,
    select,
    toggle,
    setSelection,
    clearSelection,
    startMove,
    startResize,
    updateGesture,
    finishGesture,
    cancelGesture,
    rectOf,
    elementsShownOn,
    layerOf,
    moveSelection,
    removeSelection,
    removeElements,
    duplicateSelection,
    paste,
    bringSelectionToFront,
    sendSelectionToBack,
    addElement,
    addElementInAreas,
    addLabelFor,
    nameProblem,
    renameVariable,
    renameOptionKey,
  };
});
