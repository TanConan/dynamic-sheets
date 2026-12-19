import { defineStore } from "pinia";
import { computed, ref, toRaw } from "vue";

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
  isFillableElement,
  isNamedElement,
  SHAPE_SIZES,
  type ElementOfType,
  type ElementPatch,
  type ElementType,
  type Point,
  type ShapeDisplay,
  topZ,
  type SheetElement,
} from "@/model/elements";
import { clampDelta, clampRect, gridSize, type Position, type Rect } from "@/model/layout";
import { copyName, uniqueName } from "@/model/names";
import { i18n } from "@/i18n";
import { moveItem } from "@/model/reorder";
import { createPage, createSheet, type Page, type PageSize, type Sheet, type SheetValue } from "@/model/sheet";
import { customColors, isThemeColorKey, sheetColor, themeColors, type SheetColor } from "@/model/sheet-colors";
import type { SheetFunction } from "@/model/sheet-functions";
import { MIN_ANONYMOUS_GROUP_SIZE, type SheetGroup } from "@/model/sheet-groups";
import type { SheetIcon } from "@/model/sheet-icons";
import type { SheetImage } from "@/model/sheet-images";
import { builtInStyles, customStyles, isBuiltInStyleKey, type SheetStyle } from "@/model/sheet-styles";
import { renameInTable, type SheetTable } from "@/model/sheet-tables";
import { clampPoint, fitLine, resizedLine, shapeDisplayPatch } from "@/model/shapes";
import {
  declaredNames,
  FUNCTION_TAB,
  renameInFunctionBody,
  renameInExpressionField,
  renameInTemplate,
  sourceLiteral,
  STYLE_TAB,
  TABLE_TAB,
  type BodyRename,
  type Rename,
  type Span,
  type Value,
} from "@/script";

export interface TableCellPlace {
  table: string;
  row: number;
  column: number;
}

function replacedInSource(source: string, span: Span, value: Value) {
  return source.slice(0, span.start) + sourceLiteral(value) + source.slice(span.end);
}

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
  const styles = computed(() => sheet.value.resources.styles);
  const groups = computed(() => sheet.value.resources.groups);
  const functions = computed(() => sheet.value.resources.functions);
  const elementNames = computed(() => elements.value.filter(isNamedElement).map((element) => element.name));
  const elementsById = computed(() => new Map(elements.value.map((element) => [element.id, element])));
  const labelsByTarget = computed(() => {
    const labels = new Map<string, string[]>();
    for (const element of elements.value) {
      if (element.type === "label" && element.for !== null) {
        labels.set(element.for, [...(labels.get(element.for) ?? []), element.id]);
      }
    }
    return labels;
  });

  function findElement(elementId: string) {
    return elementsById.value.get(elementId);
  }

  function labelsOf(elementId: string): readonly string[] {
    return labelsByTarget.value.get(elementId) ?? [];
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
    return JSON.stringify(toRaw(sheet.value));
  }

  function restore(saved: string) {
    replace(JSON.parse(saved) as Sheet);
  }

  function replace(next: Sheet) {
    Object.assign(sheet.value, next);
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

  function findStyle(key: string) {
    return styles.value.find((style) => style.key === key);
  }

  function addStyle(style: SheetStyle) {
    styles.value.push({ key: style.key, style: style.style });
  }

  function updateStyle(key: string, next: SheetStyle) {
    const index = styles.value.findIndex((style) => style.key === key);
    if (index === -1) {
      return;
    }
    const nextKey = isBuiltInStyleKey(key) ? key : next.key;
    styles.value.splice(index, 1, { key: nextKey, style: next.style });
    if (nextKey !== key) {
      renameReferences({ kind: "references", tab: STYLE_TAB, names: new Map([[key, nextKey]]) });
    }
  }

  function removeStyle(key: string) {
    if (!isBuiltInStyleKey(key)) {
      sheet.value.resources.styles = styles.value.filter((style) => style.key !== key);
    }
  }

  function moveStyle(key: string, index: number) {
    const style = findStyle(key);
    if (style === undefined || isBuiltInStyleKey(key)) {
      return;
    }
    const custom = customStyles(styles.value);
    moveItem(custom, style, index);
    sheet.value.resources.styles = [...builtInStyles(styles.value), ...custom];
  }

  function findGroup(key: string) {
    return groups.value.find((group) => group.key === key);
  }

  function findGroupById(groupId: string) {
    return groups.value.find((group) => group.id === groupId);
  }

  function addGroup(group: SheetGroup) {
    groups.value.push({ ...group });
  }

  function updateGroup(key: string, next: Pick<SheetGroup, "key" | "visibleWhen">) {
    const group = findGroup(key);
    if (group !== undefined) {
      group.key = next.key;
      group.visibleWhen = next.visibleWhen;
    }
  }

  function removeGroup(key: string) {
    const group = findGroup(key);
    if (group === undefined) {
      return;
    }
    sheet.value.resources.groups = groups.value.filter((candidate) => candidate !== group);
    ungroup(group.id);
  }

  function moveGroup(key: string, index: number) {
    const group = findGroup(key);
    if (group !== undefined) {
      moveItem(groups.value, group, index);
    }
  }

  function findFunction(name: string) {
    return functions.value.find((sheetFunction) => sheetFunction.name === name);
  }

  function addFunction(added: SheetFunction) {
    functions.value.push(copyFunction(added));
  }

  function updateFunction(name: string, next: SheetFunction, parameters?: ParameterChanges) {
    const index = functions.value.findIndex((sheetFunction) => sheetFunction.name === name);
    if (index === -1) {
      return;
    }
    functions.value.splice(index, 1, copyFunction(next));
    if (next.name !== name) {
      renameReferences({ kind: "references", tab: FUNCTION_TAB, names: new Map([[name, next.name]]) });
    }
    if (parameters !== undefined) {
      applyParameterChanges(next.name, parameters);
    }
  }

  function applyParameterChanges(name: string, { renames, kept, order }: ParameterChanges) {
    for (const element of elements.value) {
      if (element.type === "button" && element.function === name) {
        element.arguments = Object.fromEntries(
          Object.entries(element.arguments).flatMap(([parameter, source]) => {
            const renamed = renames.get(parameter) ?? parameter;
            return kept.has(renamed) ? [[renamed, source]] : [];
          }),
        );
      }
    }
    for (const sheetFunction of functions.value) {
      if (sheetFunction.name === name && renames.size > 0) {
        sheetFunction.body = renameInFunctionBody(sheetFunction.body, { kind: "parameters", names: renames });
      }
      if (order !== undefined) {
        sheetFunction.body = renameInFunctionBody(sheetFunction.body, { kind: "call-arguments", function: name, order });
      }
    }
  }

  function removeFunction(name: string) {
    sheet.value.resources.functions = functions.value.filter((sheetFunction) => sheetFunction.name !== name);
  }

  function moveFunction(name: string, index: number) {
    const sheetFunction = findFunction(name);
    if (sheetFunction !== undefined) {
      moveItem(functions.value, sheetFunction, index);
    }
  }

  function membersOfGroup(groupId: string) {
    return elements.value.filter((element) => element.group === groupId);
  }

  function groupElements(elementIds: readonly string[]) {
    const groupId = crypto.randomUUID();
    setElementGroup(elementIds, groupId);
    return groupId;
  }

  function ungroup(groupId: string) {
    setElementGroup(
      membersOfGroup(groupId).map((element) => element.id),
      null,
    );
  }

  function setElementGroup(elementIds: readonly string[], groupId: string | null) {
    for (const element of elementsByIds(elementIds)) {
      element.group = groupId;
    }
    settleGroups();
  }

  function settleGroups() {
    const named = new Set(groups.value.map((group) => group.id));
    const sizes = new Map<string, number>();
    for (const { group } of elements.value) {
      if (group !== null) {
        sizes.set(group, (sizes.get(group) ?? 0) + 1);
      }
    }
    for (const element of elements.value) {
      if (element.group !== null && !named.has(element.group) && (sizes.get(element.group) ?? 0) < MIN_ANONYMOUS_GROUP_SIZE) {
        element.group = null;
      }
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

  function addElement<Type extends ElementType>(pageId: string, type: Type, position: Position, display?: ShapeDisplay): ElementOfType<Type> | undefined {
    const page = findPage(pageId);
    if (page === undefined) {
      return undefined;
    }
    const created: SheetElement = createElement(type, position, elementNames.value, i18n.global.t("elements.defaultButtonLabel"));
    const element =
      created.type === "shape" && display !== undefined ? { ...created, ...clampRect({ ...created, ...SHAPE_SIZES[display] }, grid.value) } : created;
    const placed = { ...element, ...clampRect(element, grid.value), z: topZ(page.elements) + 1 };
    page.elements.push(placed.type === "shape" && display !== undefined ? { ...placed, ...shapeDisplayPatch(placed, display) } : placed);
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
      Object.assign(element, patch, clampRect({ ...element, ...patch } as SheetElement, grid.value));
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
    if (elementIds === undefined) {
      const renamedTables = tables.value.map((table) => renameInTable(table, rename));
      if (renamedTables.some((table, index) => table !== tables.value[index])) {
        sheet.value.resources.tables = renamedTables;
      }
    }
    const renamedElements = elements.value.filter((candidate) => elementIds?.has(candidate.id) ?? true);
    const renamedGroups = new Set(renamedElements.map((element) => element.group));
    for (const group of groups.value.filter((candidate) => elementIds === undefined || renamedGroups.has(candidate.id))) {
      group.visibleWhen = renameInExpressionField(group.visibleWhen, rename);
    }
    if (elementIds === undefined) {
      for (const style of styles.value) {
        style.style = renameInExpressionField(style.style, rename);
      }
      const bodyRename = functionBodyRename(rename);
      for (const sheetFunction of functions.value) {
        sheetFunction.body = renameInFunctionBody(sheetFunction.body, bodyRename);
      }
    }
    for (const element of renamedElements) {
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
    const placed = pages.value.map((page) => ({ page, originals: byZ(page.elements.filter((element) => ids.has(element.id))) }));
    const copied = copyElements(
      placed.flatMap((entry) => entry.originals),
      sheet.value.values,
      takenNames,
      groups.value,
      groups.value.map((group) => group.key),
    );
    const { copies, values } = copied;
    groups.value.push(...copied.groups);
    let start = 0;
    for (const { page, originals } of placed) {
      const pageCopies = copies.slice(start, start + originals.length);
      placeOnTop(page, pageCopies, cascadeOffset(page, pageCopies));
      start += originals.length;
    }
    Object.assign(sheet.value.values, values);
    return copies.map((copy) => copy.id);
  }

  function pasteElements(
    pageId: string,
    pasted: Pick<CopiedElements, "elements" | "values" | "groups">,
    position?: Position,
    takenNames: Iterable<string> = elementNames.value,
  ): string[] {
    const page = findPage(pageId);
    if (page === undefined || pasted.elements.length === 0) {
      return [];
    }
    const copied = copyElements(
      byZ(pasted.elements),
      pasted.values,
      takenNames,
      pasted.groups,
      groups.value.map((group) => group.key),
    );
    groups.value.push(...copied.groups);
    const copies = copied.copies.map((copy) => ({ ...copy, ...clampRect(copy, grid.value) }));
    const copiedIds = new Set(copies.map((copy) => copy.id));
    for (const copy of copies) {
      if (copy.type === "label" && copy.for !== null && !copiedIds.has(copy.for) && !isExistingLabelTarget(copy.for)) {
        copy.for = null;
      }
    }
    const offset = position === undefined ? cascadeOffset(page, copies) : { x: position.x - minOf(copies, "x"), y: position.y - minOf(copies, "y") };
    placeOnTop(page, copies, clampDelta(copies, offset, grid.value));
    Object.assign(sheet.value.values, copied.values);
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
    settleGroups();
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
    for (const element of arriving) {
      if (element.group !== null && membersOfGroup(element.group).some((member) => !arrivingIds.has(member.id))) {
        element.group = null;
      }
    }
    settleGroups();
  }

  function resizeElement(elementId: string, rect: Rect) {
    const element = findElement(elementId);
    if (element === undefined) {
      return;
    }
    const clamped = clampRect(rect, grid.value);
    if (element.type === "shape" && element.display === "line") {
      const line = resizedLine(element, clamped);
      Object.assign(element, line.rect, { points: line.points });
    } else {
      Object.assign(element, clamped);
    }
  }

  function setShapeDisplay(elementId: string, display: ShapeDisplay) {
    const element = findElement(elementId);
    if (element?.type === "shape") {
      Object.assign(element, shapeDisplayPatch(element, display));
    }
  }

  function setLinePoints(elementId: string, absolute: readonly Point[]) {
    const element = findElement(elementId);
    if (element?.type !== "shape" || element.display !== "line") {
      return;
    }
    const line = fitLine(
      absolute.map((point) => clampPoint(point, grid.value)),
      grid.value,
    );
    Object.assign(element, line.rect, { points: line.points });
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
    if (typeof source === "string" && span.end <= source.length) {
      sheet.value.values[elementId] = replacedInSource(source, span, value);
    }
  }

  function replaceInTableCell({ table: tableKey, row, column }: TableCellPlace, span: Span, value: Value) {
    const cells = tables.value.find((table) => table.key === tableKey)?.rows[row];
    const source = cells?.[column];
    if (cells !== undefined && typeof source === "string" && span.end <= source.length) {
      cells[column] = replacedInSource(source, span, value);
    }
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
    groups,
    functions,
    grid,
    elementNames,
    findElement,
    labelsOf,
    findPage,
    findPageOfElement,
    load,
    reset,
    snapshot,
    restore,
    replace,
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
    styles,
    findStyle,
    addStyle,
    updateStyle,
    removeStyle,
    moveStyle,
    findGroup,
    findGroupById,
    addGroup,
    updateGroup,
    removeGroup,
    moveGroup,
    findFunction,
    addFunction,
    updateFunction,
    removeFunction,
    moveFunction,
    membersOfGroup,
    groupElements,
    ungroup,
    setElementGroup,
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
    setShapeDisplay,
    setLinePoints,
    bringToFront,
    sendToBack,
    setValue,
    replaceInValue,
    replaceInTableCell,
    resetValues,
  };
});

export interface ParameterChanges {
  renames: ReadonlyMap<string, string>;
  kept: ReadonlySet<string>;
  order?: readonly number[];
}

function copyFunction({ name, description, params, body }: SheetFunction): SheetFunction {
  return { name, description, params: params.map((param) => ({ ...param })), body };
}

function functionBodyRename(rename: Rename): BodyRename {
  return rename.kind === "references" && rename.tab === FUNCTION_TAB ? { kind: "functions", names: rename.names } : rename;
}

export interface TableColumnRename {
  names: ReadonlyMap<string, string>;
  firstColumn?: string;
}

function copyTable({ key, matching, columns, rows }: SheetTable): SheetTable {
  return { key, matching, columns: columns.map((column) => ({ ...column })), rows: rows.map((row) => [...row]) };
}

function renameInLayout(element: SheetElement, rename: Rename) {
  element.style = renameInExpressionField(element.style, rename);
  element.visibleWhen = renameInExpressionField(element.visibleWhen, rename);
  if (isFillableElement(element)) {
    element.enabledWhen = renameInExpressionField(element.enabledWhen, rename);
  }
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
      element.decimals = renameInExpressionField(element.decimals, rename);
      element.unit = renameInTemplate(element.unit, { allowDeclarations: false }, rename);
      break;
    case "choice":
      for (const option of element.options) {
        option.label = renameInTemplate(option.label, { allowDeclarations: false }, rename);
      }
      break;
    case "image":
      element.source = renameInExpressionField(element.source, rename);
      break;
    case "button":
      element.label = renameInTemplate(element.label, { allowDeclarations: false }, rename);
      element.confirmation = renameInTemplate(element.confirmation, { allowDeclarations: false }, rename);
      element.arguments = Object.fromEntries(
        Object.entries(element.arguments).map(([parameter, source]) => [parameter, renameInExpressionField(source, rename)]),
      );
      if (rename.kind === "references" && rename.tab === FUNCTION_TAB) {
        element.function = rename.names.get(element.function) ?? element.function;
      }
      break;
    case "textarea":
    case "checkbox":
      break;
  }
}

function renameInValue(element: SheetElement, value: SheetValue | undefined, rename: Rename) {
  return element.type === "textarea" && typeof value === "string" ? renameInTemplate(value, { allowDeclarations: true }, rename) : value;
}

function copyElements(
  originals: readonly SheetElement[],
  originalValues: Readonly<Record<string, SheetValue>>,
  takenNames: Iterable<string>,
  originalGroups: readonly SheetGroup[],
  takenGroupKeys: Iterable<string>,
): { copies: SheetElement[]; values: Record<string, SheetValue>; groups: SheetGroup[] } {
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
  const groups = copyGroups(copies, originalGroups, takenGroupKeys, rename);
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
  return { copies, values, groups };
}

function copyGroups(copies: readonly SheetElement[], originalGroups: readonly SheetGroup[], takenGroupKeys: Iterable<string>, rename: Rename) {
  const takenKeys = new Set(takenGroupKeys);
  const sizes = new Map<string, number>();
  for (const { group } of copies) {
    if (group !== null) {
      sizes.set(group, (sizes.get(group) ?? 0) + 1);
    }
  }
  const groups: SheetGroup[] = [];
  const copiedIds = new Map<string, string | null>();
  for (const [groupId, size] of sizes) {
    const original = originalGroups.find((group) => group.id === groupId);
    if (original === undefined) {
      copiedIds.set(groupId, size >= MIN_ANONYMOUS_GROUP_SIZE ? crypto.randomUUID() : null);
      continue;
    }
    const key = copyName(original.key, takenKeys);
    takenKeys.add(key);
    const copy = { id: crypto.randomUUID(), key, visibleWhen: renameInExpressionField(original.visibleWhen, rename) };
    groups.push(copy);
    copiedIds.set(groupId, copy.id);
  }
  for (const copy of copies) {
    copy.group = copy.group === null ? null : (copiedIds.get(copy.group) ?? null);
  }
  return groups;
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
