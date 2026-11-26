import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { createElement, isNamedElement, type ElementOfType, type ElementType, type SheetElement } from "@/model/elements";
import { clampDelta, clampRect, gridSize, type Position, type Rect } from "@/model/layout";
import { createPage, createSheet, type Page, type PageSize, type PaletteColor, type PaletteRole, type Sheet, type SheetValue } from "@/model/sheet";
import { serializeSheet } from "@/model/sheet-file";

export const useSheetStore = defineStore("sheet", () => {
  const sheet = ref<Sheet>(createSheet());

  const pages = computed(() => sheet.value.layout.pages);
  const elements = computed(() => pages.value.flatMap((page) => page.elements));
  const values = computed(() => sheet.value.values);
  const grid = computed(() => gridSize(sheet.value.layout.page, sheet.value.layout.grid));
  const elementNames = computed(() => elements.value.filter(isNamedElement).map((element) => element.name));

  function findElement(elementId: string) {
    return elements.value.find((element) => element.id === elementId);
  }

  function findPage(pageId: string) {
    return pages.value.find((page) => page.id === pageId);
  }

  function findPageOfElement(elementId: string) {
    return pages.value.find((page) => page.elements.some((element) => element.id === elementId));
  }

  function load(next: Sheet) {
    sheet.value = next;
  }

  function reset() {
    sheet.value = createSheet();
  }

  function serialize() {
    return serializeSheet(sheet.value);
  }

  function rename(name: string) {
    sheet.value.name = name;
  }

  function setPageSize(size: PageSize) {
    sheet.value.layout.page = { ...size };
    clampAllElements();
  }

  function setCellSize(cellSize: number) {
    sheet.value.layout.grid.cellSize = cellSize;
    clampAllElements();
  }

  function setPaletteColor(role: PaletteRole, color: PaletteColor) {
    sheet.value.layout.palette[role] = { ...color };
  }

  function addPage(): Page {
    const page = createPage();
    pages.value.push(page);
    return page;
  }

  function removePage(pageId: string) {
    const page = findPage(pageId);
    if (page === undefined || pages.value.length <= 1) {
      return;
    }
    removeElements(page.elements.map((element) => element.id));
    pages.value.splice(pages.value.indexOf(page), 1);
  }

  function movePage(pageId: string, index: number) {
    const page = findPage(pageId);
    if (page === undefined) {
      return;
    }
    pages.value.splice(pages.value.indexOf(page), 1);
    pages.value.splice(Math.min(Math.max(index, 0), pages.value.length), 0, page);
  }

  function addElement<Type extends ElementType>(pageId: string, type: Type, position: Position): ElementOfType<Type> | undefined {
    const page = findPage(pageId);
    if (page === undefined) {
      return undefined;
    }
    const element = createElement(type, position, elementNames.value);
    page.elements.push({ ...element, ...clampRect(element, grid.value), z: topZ(page) + 1 });
    return page.elements.at(-1) as ElementOfType<Type>;
  }

  function replaceElement(element: SheetElement) {
    const page = findPageOfElement(element.id);
    if (page === undefined) {
      return;
    }
    const index = page.elements.findIndex((candidate) => candidate.id === element.id);
    page.elements[index] = { ...element, ...clampRect(element, grid.value) };
  }

  function removeElements(elementIds: readonly string[]) {
    const removed = new Set(elementIds);
    for (const page of pages.value) {
      page.elements = page.elements.filter((element) => !removed.has(element.id));
    }
    for (const element of elements.value) {
      if (element.type === "label" && element.for !== null && removed.has(element.for)) {
        element.for = null;
      }
    }
    for (const elementId of removed) {
      delete sheet.value.values[elementId];
    }
  }

  function moveElements(elementIds: readonly string[], delta: Position) {
    const moved = elementsByIds(elementIds);
    const allowed = clampDelta(moved, delta, grid.value);
    for (const element of moved) {
      element.x += allowed.x;
      element.y += allowed.y;
    }
  }

  function resizeElement(elementId: string, rect: Rect) {
    const element = findElement(elementId);
    if (element !== undefined) {
      Object.assign(element, clampRect(rect, grid.value));
    }
  }

  function bringToFront(elementIds: readonly string[]) {
    restack(elementIds, (page) => topZ(page) + 1);
  }

  function sendToBack(elementIds: readonly string[]) {
    restack(elementIds, (page, count) => bottomZ(page) - count);
  }

  function setValue(elementId: string, value: SheetValue) {
    sheet.value.values[elementId] = value;
  }

  function resetValues() {
    sheet.value.values = {};
  }

  function elementsByIds(elementIds: readonly string[]) {
    const ids = new Set(elementIds);
    return elements.value.filter((element) => ids.has(element.id));
  }

  function clampAllElements() {
    for (const element of elements.value) {
      Object.assign(element, clampRect(element, grid.value));
    }
  }

  function restack(elementIds: readonly string[], startZ: (page: Page, count: number) => number) {
    const ids = new Set(elementIds);
    for (const page of pages.value) {
      const restacked = page.elements.filter((element) => ids.has(element.id)).toSorted((a, b) => a.z - b.z);
      const start = startZ(page, restacked.length);
      restacked.forEach((element, index) => {
        element.z = start + index;
      });
    }
  }

  return {
    sheet,
    pages,
    elements,
    values,
    grid,
    elementNames,
    findElement,
    findPage,
    findPageOfElement,
    load,
    reset,
    serialize,
    rename,
    setPageSize,
    setCellSize,
    setPaletteColor,
    addPage,
    removePage,
    movePage,
    addElement,
    replaceElement,
    removeElements,
    moveElements,
    resizeElement,
    bringToFront,
    sendToBack,
    setValue,
    resetValues,
  };
});

function topZ(page: Page) {
  return page.elements.reduce((max, element) => Math.max(max, element.z), -1);
}

function bottomZ(page: Page) {
  return page.elements.reduce((min, element) => Math.min(min, element.z), 0);
}
