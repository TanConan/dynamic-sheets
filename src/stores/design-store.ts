import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";

import type { CopiedElements } from "@/model/clipboard";
import { byZ, newElementSize, type ElementType, type Point, type ShapeDisplay, type ShapeElement, topZ, type SheetElement } from "@/model/elements";
import { clampDelta, findFreeSpot, rectContains, resizeRect, type Position, type Rect, type ResizeHandle } from "@/model/layout";
import type { Page } from "@/model/sheet";
import { parseStyleSource, withStyleReference } from "@/script";
import { absolutePoints, clampPoint, fitLine, HALF_CELLS, insertedPoint, movedPoint, removedPoint, scaledPoints } from "@/model/shapes";
import { useEditorStore } from "@/stores/editor-store";
import { useHistoryStore } from "@/stores/history-store";
import { useResourcePasteStore } from "@/stores/resource-paste-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export type Gesture =
  | { kind: "move"; pageId: string; fromPageId: string; elementIds: string[]; delta: Position; pointer: Position }
  | { kind: "resize"; pageId: string; elementId: string; handle: ResizeHandle; delta: Position; pointer: Position }
  | { kind: "point"; pageId: string; elementId: string; index: number; insert: boolean; point: Point; delta: Position; pointer: Position };

export interface LineGeometry {
  rect: Rect;
  points: Point[];
}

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
  const showHidden = ref(false);

  const showsHidden = computed(() => editor.mode === "design" && showHidden.value);

  const selectedGroupIds = computed(() => {
    const ids = new Set(selectedIds.value);
    const groupIds = new Set(selectedElements.value.flatMap((element) => (element.group === null ? [] : [element.group])));
    return [...groupIds].filter((groupId) => sheetStore.membersOfGroup(groupId).every((member) => ids.has(member.id)));
  });

  const selectedGroupId = computed(() => {
    const [groupId] = selectedGroupIds.value;
    return selectedGroupIds.value.length === 1 && groupId !== undefined && sheetStore.membersOfGroup(groupId).length === selectedIds.value.length
      ? groupId
      : undefined;
  });

  const enclosingGroupId = computed(() => {
    const groupId = singleSelection.value?.group ?? null;
    return groupId !== null && sheetStore.membersOfGroup(groupId).length > 1 ? groupId : undefined;
  });

  const selectedPageId = computed(() => {
    const pageIds = new Set(selectedIds.value.map((id) => sheetStore.findPageOfElement(id)?.id));
    const [pageId] = pageIds;
    return pageIds.size === 1 ? pageId : undefined;
  });

  const canGroup = computed(
    () => selectedElements.value.length >= 2 && selectedPageId.value !== undefined && selectedElements.value.every((element) => element.group === null),
  );

  const groupedSelection = computed(() => selectedElements.value.filter((element) => element.group !== null));

  const offeredGroups = computed(() => groupsOfferedFor(selectedIds.value));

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

  function unitOf(elementId: string): string[] {
    const group = sheetStore.findElement(elementId)?.group ?? null;
    return group === null ? [elementId] : sheetStore.membersOfGroup(group).map((member) => member.id);
  }

  function pick(elementId: string) {
    const group = sheetStore.findElement(elementId)?.group ?? null;
    const insideGroup = group !== null && selectedElements.value.length > 0 && selectedElements.value.every((element) => element.group === group);
    setSelection(insideGroup ? [elementId] : unitOf(elementId));
  }

  function collapseTo(elementId: string) {
    const unit = unitOf(elementId);
    const isUnitSelected = selectedIds.value.length === unit.length && unit.every(isSelected);
    setSelection(isUnitSelected && unit.length > 1 ? [elementId] : unit);
  }

  function toggle(elementId: string) {
    const unit = unitOf(elementId);
    const removed = new Set(unit);
    selectedIds.value = unit.every(isSelected) ? selectedIds.value.filter((id) => !removed.has(id)) : [...new Set([...selectedIds.value, ...unit])];
  }

  function selectUnits(elementIds: readonly string[]) {
    setSelection(elementIds.flatMap(unitOf));
  }

  function setSelection(elementIds: readonly string[]) {
    selectedIds.value = [...new Set(elementIds)];
  }

  function setShowHidden(shown: boolean) {
    showHidden.value = shown;
    if (!shown) {
      selectedIds.value = selectedIds.value.filter((id) => !script.isHidden(id));
    }
  }

  function isShown(elementId: string) {
    return showsHidden.value || !script.isHidden(elementId);
  }

  function groupsOfferedFor(elementIds: readonly string[]) {
    const pageIds = new Set(elementIds.map((id) => sheetStore.findPageOfElement(id)?.id));
    const [pageId] = pageIds;
    if (pageIds.size !== 1 || pageId === undefined) {
      return [];
    }
    return sheetStore.groups.filter((group) => {
      const members = sheetStore.membersOfGroup(group.id);
      return members.length === 0 || sheetStore.findPageOfElement(members[0]?.id ?? "")?.id === pageId;
    });
  }

  function groupSelection() {
    if (canGroup.value) {
      sheetStore.groupElements(selectedIds.value);
      history.commit();
    }
  }

  function ungroupSelection() {
    const groupIds = selectedGroupIds.value;
    if (groupIds.length > 0) {
      groupIds.forEach((groupId) => sheetStore.ungroup(groupId));
      history.commit();
    }
  }

  function addToGroup(elementIds: readonly string[], groupId: string | null) {
    if (groupId === null || groupsOfferedFor(elementIds).some((group) => group.id === groupId)) {
      sheetStore.setElementGroup(elementIds, groupId);
      history.commit();
    }
  }

  function addSelectionToGroup(groupId: string) {
    addToGroup(selectedIds.value, groupId);
  }

  function removeSelectionFromGroup() {
    const grouped = groupedSelection.value.map((element) => element.id);
    if (grouped.length > 0) {
      addToGroup(grouped, null);
    }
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

  function startPointDrag(elementId: string, index: number, insert: boolean, pageId: string, pointer: Position) {
    select(elementId);
    gesture.value = { kind: "point", pageId, elementId, index, insert, point: halfCellAt(pointer), delta: { x: 0, y: 0 }, pointer };
  }

  function halfCellAt(pointer: Position): Point {
    return clampPoint([pointer.x * HALF_CELLS, pointer.y * HALF_CELLS], sheetStore.grid);
  }

  function updateGesture(delta: Position, pointer: Position, pageId?: string) {
    const current = gesture.value;
    if (current === null) {
      return;
    }
    current.delta = delta;
    current.pointer = pointer;
    if (current.kind === "point") {
      current.point = halfCellAt(pointer);
    }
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
    } else if (current?.kind === "point") {
      const element = sheetStore.findElement(current.elementId);
      if (element?.type === "shape") {
        sheetStore.setLinePoints(element.id, draggedPoints(element, current));
        history.commit();
      }
    }
  }

  function draggedPoints(element: ShapeElement, drag: Extract<Gesture, { kind: "point" }>): Point[] {
    const absolute = absolutePoints(element, element.points);
    return drag.insert ? insertedPoint(absolute, drag.index, drag.point) : movedPoint(absolute, drag.index, drag.point);
  }

  function lineOf(element: ShapeElement): LineGeometry {
    const current = gesture.value;
    if (current?.kind === "point" && current.elementId === element.id) {
      return fitLine(draggedPoints(element, current), sheetStore.grid);
    }
    const rect = rectOf(element);
    return { rect, points: rect === element ? element.points : scaledPoints(element.points, element, rect) };
  }

  function selectionHasNamedStyle(key: string) {
    return selectedElements.value.length > 0 && selectedElements.value.every((element) => parseStyleSource(element.style)?.references.includes(key) === true);
  }

  function toggleSelectionNamedStyle(key: string) {
    const included = !selectionHasNamedStyle(key);
    for (const element of selectedElements.value) {
      sheetStore.updateElement(element.id, { style: withStyleReference(element.style, key, included) });
    }
    history.commit();
  }

  function moveLinePoint(elementId: string, index: number, delta: Position) {
    const element = sheetStore.findElement(elementId);
    if (element?.type !== "shape") {
      return;
    }
    const absolute = absolutePoints(element, element.points);
    const point = absolute[index];
    if (point !== undefined) {
      sheetStore.setLinePoints(elementId, movedPoint(absolute, index, [point[0] + delta.x, point[1] + delta.y]));
      history.commit(`point:${elementId}:${index}`);
    }
  }

  function removeLinePoint(elementId: string, index: number) {
    const element = sheetStore.findElement(elementId);
    if (element?.type === "shape") {
      sheetStore.setLinePoints(elementId, removedPoint(absolutePoints(element, element.points), index));
      history.commit();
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
    if (current?.kind === "point" && current.elementId === element.id && element.type === "shape") {
      return lineOf(element).rect;
    }
    return element;
  }

  function elementsShownOn(page: Page): readonly SheetElement[] {
    const moved = transfer.value;
    const placed =
      moved === undefined
        ? page.elements
        : [...page.elements.filter((element) => !moved.ids.has(element.id)), ...(moved.pageId === page.id ? moved.arriving : [])];
    return placed.filter((element) => isShown(element.id));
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
    const pastedIds = sheetStore.pasteElements(placement.pageId, copied, placement.position, variableNames());
    setSelection(pastedIds);
    if (!resourcePaste.start(copied.resources, pastedIds)) {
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

  function addElement(type: ElementType, pageId: string, position: Position, display?: ShapeDisplay) {
    const element = sheetStore.addElement(pageId, type, position, display);
    if (element !== undefined) {
      select(element.id);
      history.commit();
    }
    return element;
  }

  function addElementInAreas(type: ElementType, areas: readonly PageArea[], display?: ShapeDisplay) {
    const size = newElementSize({ type, display });
    for (const { pageId, area } of areas) {
      const occupied = sheetStore.findPage(pageId)?.elements ?? [];
      const position = findFreeSpot(size, occupied, area);
      if (position !== undefined) {
        return addElement(type, pageId, position, display);
      }
    }
    const [fallback] = areas;
    const pageId = fallback?.pageId ?? sheetStore.pages[0]?.id;
    return pageId === undefined ? undefined : addElement(type, pageId, fallback === undefined ? { x: 0, y: 0 } : fallback.area, display);
  }

  function addLabelFor(elementId: string) {
    const label = sheetStore.addLabelFor(elementId);
    if (label !== undefined) {
      select(label.id);
      history.commit();
    }
    return label;
  }

  return {
    selectedIds,
    selectedElements,
    singleSelection,
    selectedGroupIds,
    selectedGroupId,
    enclosingGroupId,
    canGroup,
    groupedSelection,
    offeredGroups,
    showHidden,
    showsHidden,
    gesture,
    isSelected,
    isShown,
    select,
    pick,
    collapseTo,
    toggle,
    selectUnits,
    setSelection,
    setShowHidden,
    unitOf,
    groupsOfferedFor,
    groupSelection,
    ungroupSelection,
    addToGroup,
    addSelectionToGroup,
    removeSelectionFromGroup,
    clearSelection,
    startMove,
    startResize,
    updateGesture,
    finishGesture,
    cancelGesture,
    rectOf,
    lineOf,
    startPointDrag,
    selectionHasNamedStyle,
    toggleSelectionNamedStyle,
    moveLinePoint,
    removeLinePoint,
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
  };
});
