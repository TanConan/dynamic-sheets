import { defineStore } from "pinia";
import { computed, ref } from "vue";

import type { CopiedElements } from "@/model/clipboard";
import {
  bottomZ,
  byZ,
  copyElement,
  createElement,
  createOption,
  defaultElementSizes,
  isChoiceElement,
  isLabelable,
  isNamedElement,
  type ElementOfType,
  type ElementPatch,
  type ElementType,
  topZ,
  type SheetElement,
} from "@/model/elements";
import { clampDelta, clampRect, gridSize, type Position, type Rect } from "@/model/layout";
import { copyName, uniqueName } from "@/model/names";
import { i18n } from "@/i18n";
import { moveItem } from "@/model/reorder";
import { createPage, createSheet, type Page, type PageSize, type Sheet, type SheetValue } from "@/model/sheet";
import { customColors, isThemeColorKey, sheetColor, themeColors, type SheetColor } from "@/model/sheet-colors";
import type { SheetIcon } from "@/model/sheet-icons";
import type { SheetImage } from "@/model/sheet-images";
import { renameCellReferences, type SheetTable } from "@/model/sheet-tables";
import {
  declaredNames,
  isReferenceTab,
  renameInExpressionField,
  renameInTemplate,
  sourceLiteral,
  TABLE_TAB,
  type Rename,
  type Span,
  type Value,
} from "@/script";

export const useSheetStore = defineStore("sheet", () => {
  const sheet = ref<Sheet>(createSheet(defaultPageName(1)));

  const pages = computed(() => sheet.value.layout.pages);
  const elements = computed(() => pages.value.flatMap((page) => page.elements));
  const values = computed(() => sheet.value.values);
  const grid = computed(() => gridSize(sheet.value.layout.page, sheet.value.layout.grid));
  const colors = computed(() => sheet.value.resources.colors);
  const icons = computed(() => sheet.value.resources.icons);
  const images = computed(() => sheet.value.resources.images);
  const tables = computed(() => sheet.value.resources.tables);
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
    sheet.value = createSheet(defaultPageName(1));
  }

  function snapshot() {
    return JSON.stringify(sheet.value);
  }

  function restore(saved: string) {
    Object.assign(sheet.value, JSON.parse(saved) as Sheet);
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

  function findColor(key: string) {
    return colors.value.find((color) => color.key === key);
  }

  function addColor(color: SheetColor) {
    colors.value.push(sheetColor(color.key, color));
  }

  function updateColor(key: string, next: SheetColor) {
    const index = colors.value.findIndex((color) => color.key === key);
    if (index === -1) {
      return;
    }
    const nextKey = isThemeColorKey(key) ? key : next.key;
    colors.value.splice(index, 1, sheetColor(nextKey, next));
    if (nextKey !== key) {
      renameReferences({ kind: "references", tab: "color", names: new Map([[key, nextKey]]) });
    }
  }

  function removeColor(key: string) {
    if (!isThemeColorKey(key)) {
      sheet.value.resources.colors = colors.value.filter((color) => color.key !== key);
    }
  }

  function moveColor(key: string, index: number) {
    const color = findColor(key);
    if (color === undefined || isThemeColorKey(key)) {
      return;
    }
    const custom = customColors(colors.value);
    moveItem(custom, color, index);
    sheet.value.resources.colors = [...themeColors(colors.value), ...custom];
  }

  function findIcon(key: string) {
    return icons.value.find((icon) => icon.key === key);
  }

  function addIcons(added: readonly SheetIcon[]) {
    icons.value.push(...added.map(({ key, file }) => ({ key, file })));
  }

  function updateIcon(key: string, next: SheetIcon) {
    const index = icons.value.findIndex((icon) => icon.key === key);
    if (index === -1) {
      return;
    }
    icons.value.splice(index, 1, { key: next.key, file: next.file });
    if (next.key !== key) {
      renameReferences({ kind: "references", tab: "icon", names: new Map([[key, next.key]]) });
    }
  }

  function removeIcon(key: string) {
    sheet.value.resources.icons = icons.value.filter((icon) => icon.key !== key);
  }

  function moveIcon(key: string, index: number) {
    const icon = findIcon(key);
    if (icon !== undefined) {
      moveItem(icons.value, icon, index);
    }
  }

  function findImage(key: string) {
    return images.value.find((image) => image.key === key);
  }

  function addImages(added: readonly SheetImage[]) {
    images.value.push(...added.map(({ key, source, description }) => ({ key, source: { ...source }, description })));
  }

  function updateImage(key: string, next: SheetImage) {
    const index = images.value.findIndex((image) => image.key === key);
    if (index === -1) {
      return;
    }
    images.value.splice(index, 1, { key: next.key, source: { ...next.source }, description: next.description });
    if (next.key !== key) {
      renameReferences({ kind: "references", tab: "image", names: new Map([[key, next.key]]) });
    }
  }

  function removeImage(key: string) {
    sheet.value.resources.images = images.value.filter((image) => image.key !== key);
  }

  function moveImage(key: string, index: number) {
    const image = findImage(key);
    if (image !== undefined) {
      moveItem(images.value, image, index);
    }
  }

  function findTable(key: string) {
    return tables.value.find((table) => table.key === key);
  }

  function addTables(added: readonly SheetTable[]) {
    tables.value.push(...added.map(copyTable));
  }

  function updateTable(key: string, next: SheetTable, columns?: TableColumnRename) {
    const index = tables.value.findIndex((table) => table.key === key);
    if (index === -1) {
      return;
    }
    if (columns !== undefined && (columns.names.size > 0 || columns.firstColumn !== undefined)) {
      renameReferences({ kind: "table-columns", table: key, ...columns });
    }
    tables.value.splice(index, 1, copyTable(next));
    if (next.key !== key) {
      renameReferences({ kind: "references", tab: TABLE_TAB, names: new Map([[key, next.key]]) });
    }
  }

  function removeTable(key: string) {
    sheet.value.resources.tables = tables.value.filter((table) => table.key !== key);
  }

  function moveTable(key: string, index: number) {
    const table = findTable(key);
    if (table !== undefined) {
      moveItem(tables.value, table, index);
    }
  }

  function addPage(): Page {
    const takenNames = new Set(pages.value.map((page) => page.name));
    let number = pages.value.length + 1;
    while (takenNames.has(defaultPageName(number))) {
      number++;
    }
    const page = createPage(defaultPageName(number));
    pages.value.push(page);
    return page;
  }

  function renamePage(pageId: string, name: string) {
    const page = findPage(pageId);
    if (page !== undefined) {
      page.name = name;
    }
  }

  function setPageNameVisible(pageId: string, visible: boolean) {
    const page = findPage(pageId);
    if (page !== undefined) {
      page.showName = visible;
    }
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
    if (page !== undefined) {
      moveItem(pages.value, page, index);
    }
  }

  function addElement<Type extends ElementType>(pageId: string, type: Type, position: Position): ElementOfType<Type> | undefined {
    const page = findPage(pageId);
    if (page === undefined) {
      return undefined;
    }
    const element = createElement(type, position, elementNames.value);
    page.elements.push({ ...element, ...clampRect(element, grid.value), z: topZ(page.elements) + 1 });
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

  function updateElement(elementId: string, patch: ElementPatch) {
    const element = findElement(elementId);
    if (element !== undefined) {
      replaceElement({ ...element, ...patch } as SheetElement);
    }
  }

  function choiceElement(elementId: string) {
    const element = findElement(elementId);
    return element !== undefined && isChoiceElement(element) ? element : undefined;
  }

  function addOption(elementId: string, label: string) {
    const element = choiceElement(elementId);
    if (element !== undefined) {
      const key = uniqueName(
        "option",
        element.options.map((option) => option.key),
      );
      element.options.push(createOption(key, label));
    }
  }

  function removeOption(elementId: string, optionId: string) {
    const element = choiceElement(elementId);
    const option = element?.options.find((candidate) => candidate.id === optionId);
    if (element === undefined || option === undefined) {
      return;
    }
    if (sheet.value.values[elementId] === option.key) {
      delete sheet.value.values[elementId];
    }
    element.options = element.options.filter((candidate) => candidate.id !== optionId);
  }

  function moveOption(elementId: string, optionId: string, index: number) {
    const element = choiceElement(elementId);
    const option = element?.options.find((candidate) => candidate.id === optionId);
    if (element !== undefined && option !== undefined) {
      moveItem(element.options, option, index);
    }
  }

  function setOptionLabel(elementId: string, optionId: string, label: string) {
    const option = choiceElement(elementId)?.options.find((candidate) => candidate.id === optionId);
    if (option !== undefined) {
      option.label = label;
    }
  }

  function setOptionKey(elementId: string, optionId: string, key: string) {
    const option = choiceElement(elementId)?.options.find((candidate) => candidate.id === optionId);
    if (option === undefined) {
      return;
    }
    if (sheet.value.values[elementId] === option.key) {
      sheet.value.values[elementId] = key;
    }
    option.key = key;
  }

  function renameReferences(rename: Rename, elementIds?: ReadonlySet<string>) {
    if (elementIds === undefined && rename.kind === "references" && isReferenceTab(rename.tab)) {
      sheet.value.resources.tables = tables.value.map((table) => renameCellReferences(table, rename.tab, rename.names));
    }
    for (const element of elements.value.filter((candidate) => elementIds?.has(candidate.id) ?? true)) {
      renameInLayout(element, rename);
      const value = renameInValue(element, sheet.value.values[element.id], rename);
      if (value !== undefined) {
        sheet.value.values[element.id] = value;
      }
    }
  }

  function renameVariable(from: string, to: string) {
    for (const element of elements.value) {
      if (isNamedElement(element) && element.name === from) {
        element.name = to;
      }
    }
    renameReferences({ kind: "variables", names: new Map([[from, to]]) });
  }

  function duplicateElements(elementIds: readonly string[], takenNames: Iterable<string> = elementNames.value): string[] {
    const ids = new Set(elementIds);
    const groups = pages.value.map((page) => ({ page, originals: byZ(page.elements.filter((element) => ids.has(element.id))) }));
    const { copies, values } = copyGroup(
      groups.flatMap((group) => group.originals),
      sheet.value.values,
      takenNames,
    );
    let start = 0;
    for (const { page, originals } of groups) {
      const pageCopies = copies.slice(start, start + originals.length);
      placeOnTop(page, pageCopies, cascadeOffset(page, pageCopies));
      start += originals.length;
    }
    Object.assign(sheet.value.values, values);
    return copies.map((copy) => copy.id);
  }

  function pasteElements(
    pageId: string,
    pasted: Pick<CopiedElements, "elements" | "values">,
    position?: Position,
    takenNames: Iterable<string> = elementNames.value,
  ): string[] {
    const page = findPage(pageId);
    if (page === undefined || pasted.elements.length === 0) {
      return [];
    }
    const group = copyGroup(byZ(pasted.elements), pasted.values, takenNames);
    const copies = group.copies.map((copy) => ({ ...copy, ...clampRect(copy, grid.value) }));
    const copiedIds = new Set(copies.map((copy) => copy.id));
    for (const copy of copies) {
      if (copy.type === "label" && copy.for !== null && !copiedIds.has(copy.for) && !isExistingLabelTarget(copy.for)) {
        copy.for = null;
      }
    }
    const offset = position === undefined ? cascadeOffset(page, copies) : { x: position.x - minOf(copies, "x"), y: position.y - minOf(copies, "y") };
    placeOnTop(page, copies, clampDelta(copies, offset, grid.value));
    Object.assign(sheet.value.values, group.values);
    return copies.map((copy) => copy.id);
  }

  function isExistingLabelTarget(elementId: string) {
    const target = findElement(elementId);
    return target !== undefined && isLabelable(target);
  }

  function cascadeOffset(page: Page, copies: readonly SheetElement[]): Position {
    const occupied = new Set(page.elements.map(rectKey));
    let offset = { x: 0, y: 0 };
    while (copies.some((copy) => occupied.has(rectKey({ ...copy, x: copy.x + offset.x, y: copy.y + offset.y })))) {
      const next = clampDelta(copies, { x: offset.x + 1, y: offset.y + 1 }, grid.value);
      if (next.x === offset.x && next.y === offset.y) {
        break;
      }
      offset = next;
    }
    return offset;
  }

  function addLabelFor(elementId: string): ElementOfType<"label"> | undefined {
    const target = findElement(elementId);
    const page = findPageOfElement(elementId);
    if (target === undefined || page === undefined || !isNamedElement(target)) {
      return undefined;
    }
    const { w } = defaultElementSizes.label;
    const h = Math.min(target.h, defaultElementSizes.label.h);
    const position = target.x >= w ? { x: target.x - w, y: target.y } : { x: target.x, y: target.y - h };
    const label = addElement(page.id, "label", position);
    if (label !== undefined) {
      Object.assign(label, clampRect({ ...position, w: target.x >= w ? w : Math.max(w, target.w), h }, grid.value), {
        content: target.name,
        for: target.id,
      });
    }
    return label;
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

  function moveElements(elementIds: readonly string[], delta: Position, pageId?: string) {
    const moved = elementsByIds(elementIds);
    const allowed = clampDelta(moved, delta, grid.value);
    for (const element of moved) {
      element.x += allowed.x;
      element.y += allowed.y;
    }
    const target = pageId === undefined ? undefined : findPage(pageId);
    if (target !== undefined) {
      transferToPage(moved, target);
    }
  }

  function transferToPage(moved: readonly SheetElement[], target: Page) {
    const arriving = byZ(moved.filter((element) => !target.elements.includes(element)));
    const arrivingIds = new Set(arriving.map((element) => element.id));
    for (const page of pages.value) {
      if (page !== target) {
        page.elements = page.elements.filter((element) => !arrivingIds.has(element.id));
      }
    }
    let z = topZ(target.elements);
    for (const element of arriving) {
      element.z = ++z;
      target.elements.push(element);
    }
  }

  function resizeElement(elementId: string, rect: Rect) {
    const element = findElement(elementId);
    if (element !== undefined) {
      Object.assign(element, clampRect(rect, grid.value));
    }
  }

  function bringToFront(elementIds: readonly string[]) {
    restack(elementIds, (page) => topZ(page.elements) + 1);
  }

  function sendToBack(elementIds: readonly string[]) {
    restack(elementIds, (page, count) => bottomZ(page.elements) - count);
  }

  function setValue(elementId: string, value: SheetValue) {
    sheet.value.values[elementId] = value;
  }

  function replaceInValue(elementId: string, span: Span, value: Value) {
    const source = sheet.value.values[elementId];
    if (typeof source !== "string" || span.end > source.length) {
      return;
    }
    sheet.value.values[elementId] = source.slice(0, span.start) + sourceLiteral(value) + source.slice(span.end);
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
      const restacked = byZ(page.elements.filter((element) => ids.has(element.id)));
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
    colors,
    icons,
    images,
    tables,
    grid,
    elementNames,
    findElement,
    findPage,
    findPageOfElement,
    load,
    reset,
    snapshot,
    restore,
    rename,
    setPageSize,
    setCellSize,
    findColor,
    addColor,
    updateColor,
    removeColor,
    moveColor,
    findIcon,
    findImage,
    addImages,
    updateImage,
    removeImage,
    moveImage,
    findTable,
    addTables,
    updateTable,
    removeTable,
    moveTable,
    addIcons,
    updateIcon,
    removeIcon,
    moveIcon,
    addPage,
    renamePage,
    setPageNameVisible,
    removePage,
    movePage,
    addElement,
    replaceElement,
    updateElement,
    addOption,
    removeOption,
    moveOption,
    setOptionLabel,
    setOptionKey,
    renameReferences,
    renameVariable,
    duplicateElements,
    pasteElements,
    addLabelFor,
    removeElements,
    moveElements,
    resizeElement,
    bringToFront,
    sendToBack,
    setValue,
    replaceInValue,
    resetValues,
  };
});

export interface TableColumnRename {
  names: ReadonlyMap<string, string>;
  firstColumn?: string;
}

function copyTable({ key, matching, columns, rows }: SheetTable): SheetTable {
  return { key, matching, columns: columns.map((column) => ({ ...column })), rows: rows.map((row) => [...row]) };
}

function renameInLayout(element: SheetElement, rename: Rename) {
  element.style = renameInExpressionField(element.style, rename);
  switch (element.type) {
    case "text":
    case "label":
      element.content = renameInTemplate(element.content, { allowDeclarations: false }, rename);
      break;
    case "number":
      element.min = renameInExpressionField(element.min, rename);
      element.max = renameInExpressionField(element.max, rename);
      element.step = renameInExpressionField(element.step, rename);
      element.segments = renameInExpressionField(element.segments, rename);
      break;
    case "choice":
      for (const option of element.options) {
        option.label = renameInTemplate(option.label, { allowDeclarations: false }, rename);
      }
      break;
    case "image":
      element.source = renameInExpressionField(element.source, rename);
      break;
    case "textarea":
    case "checkbox":
      break;
  }
}

function renameInValue(element: SheetElement, value: SheetValue | undefined, rename: Rename) {
  return element.type === "textarea" && typeof value === "string" ? renameInTemplate(value, { allowDeclarations: true }, rename) : value;
}

function copyGroup(
  originals: readonly SheetElement[],
  originalValues: Readonly<Record<string, SheetValue>>,
  takenNames: Iterable<string>,
): { copies: SheetElement[]; values: Record<string, SheetValue> } {
  const taken = new Set(takenNames);
  const renamed = new Map<string, string>();
  const nameCopy = (name: string) => {
    const copy = copyName(name, taken);
    taken.add(copy);
    if (copy !== name) {
      renamed.set(name, copy);
    }
    return copy;
  };

  const copiedIds = new Map<string, string>();
  const copies = originals.map((original) => {
    const copy = copyElement(original);
    if (isNamedElement(copy)) {
      copy.name = nameCopy(copy.name);
    }
    copiedIds.set(original.id, copy.id);
    return copy;
  });
  for (const original of originals) {
    const value = originalValues[original.id];
    if (original.type === "textarea" && typeof value === "string") {
      for (const name of declaredNames(value).filter((declared) => !renamed.has(declared))) {
        nameCopy(name);
      }
    }
  }

  const rename: Rename = { kind: "variables", names: renamed };
  const values: Record<string, SheetValue> = {};
  for (const [index, copy] of copies.entries()) {
    if (copy.type === "label" && copy.for !== null) {
      copy.for = copiedIds.get(copy.for) ?? copy.for;
    }
    renameInLayout(copy, rename);
    const value = renameInValue(copy, originalValues[originals[index]?.id ?? ""], rename);
    if (value !== undefined) {
      values[copy.id] = value;
    }
  }
  return { copies, values };
}

function placeOnTop(page: Page, copies: readonly SheetElement[], offset: Position) {
  let z = topZ(page.elements);
  for (const copy of copies) {
    page.elements.push({ ...copy, x: copy.x + offset.x, y: copy.y + offset.y, z: ++z });
  }
}

function minOf(rects: readonly Rect[], axis: "x" | "y") {
  return Math.min(...rects.map((rect) => rect[axis]));
}

function rectKey({ x, y, w, h }: Rect) {
  return `${x},${y},${w},${h}`;
}

function defaultPageName(number: number) {
  return i18n.global.t("sheet.page", { number });
}
