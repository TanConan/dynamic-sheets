<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { elementIcons } from "@/components/sheet/element-icons";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import IconButton from "@/components/ui/IconButton.vue";
import TreeList from "@/components/ui/TreeList.vue";
import { useLocate } from "@/composables/use-locate";
import { argumentParameterOf, isNamedElement, optionLabelField, type SheetElement } from "@/model/elements";
import { lineNumberAt, type Span } from "@/script";
import type { ElementUse, FunctionUse, GroupUse, MemberUse, TableCellUse, Use } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useTableStore } from "@/stores/table-store";
import IconGroup from "~icons/lucide/group";
import IconLocate from "~icons/lucide/locate";
import IconSquareFunction from "~icons/lucide/square-function";
import IconTable from "~icons/lucide/table";

interface Label {
  text: string;
  highlights: Span[];
}

type PlacedUse = ElementUse | GroupUse | FunctionUse;

type UseItem =
  | { id: string; kind: "element"; element: SheetElement; label: Label; uses: readonly ElementUse[]; children?: UseItem[] }
  | { id: string; kind: "group"; group: string; uses: readonly GroupUse[]; children?: UseItem[] }
  | { id: string; kind: "function"; name: string; uses: readonly FunctionUse[]; children?: UseItem[] }
  | { id: string; kind: "member"; element: SheetElement; label: Label; use: MemberUse }
  | { id: string; kind: "occurrence"; use: PlacedUse; place: string; highlights: Span[] }
  | { id: string; kind: "table"; use: TableCellUse; column: string };

const props = defineProps<{
  uses: readonly Use[];
}>();

const { t } = useI18n();
const sheetStore = useSheetStore();
const tables = useTableStore();
const { locate, locateGroup, locateFunction, showElements } = useLocate();

const elementUses = computed(() => props.uses.filter((use) => use.kind === "element"));
const groupUses = computed(() => props.uses.filter((use) => use.kind === "group"));
const memberUses = computed(() => props.uses.filter((use) => use.kind === "member"));
const tableUses = computed(() => props.uses.filter((use) => use.kind === "table"));
const functionUses = computed(() => props.uses.filter((use) => use.kind === "function"));

function occurrencesOf(id: string, uses: readonly PlacedUse[], placeOf: (use: PlacedUse) => string): UseItem[] {
  return uses.map((use, index): UseItem => ({
    id: `${id}:${index}`,
    kind: "occurrence",
    use,
    place: placeOf(use),
    highlights: [shiftSpan(use.span, use.expressionStart)],
  }));
}

const items = computed((): UseItem[] => [
  ...[...Map.groupBy(elementUses.value, (use) => use.elementId)].flatMap(([elementId, uses]): UseItem[] => {
    const element = sheetStore.findElement(elementId);
    if (element === undefined) {
      return [];
    }
    const occurrences = occurrencesOf(elementId, uses, (use) => (use.kind === "element" ? placeOf(element, use) : ""));
    return [{ id: elementId, kind: "element", element, label: labelOf(element, uses), uses, ...(uses.length > 1 ? { children: occurrences } : {}) }];
  }),
  ...[...Map.groupBy(groupUses.value, (use) => use.groupId)].map(([groupId, uses]): UseItem => {
    const occurrences = occurrencesOf(groupId, uses, () => t("uses.fields.visibleWhen"));
    return { id: groupId, kind: "group", group: uses[0]?.group ?? "", uses, ...(uses.length > 1 ? { children: occurrences } : {}) };
  }),
  ...[...Map.groupBy(functionUses.value, (use) => use.function)].map(([name, uses]): UseItem => {
    const occurrences = occurrencesOf(`function:${name}`, uses, (use) => lineLabelOf(use));
    return { id: `function:${name}`, kind: "function", name, uses, ...(uses.length > 1 ? { children: occurrences } : {}) };
  }),
  ...memberUses.value.flatMap((use): UseItem[] => {
    const element = sheetStore.findElement(use.elementId);
    return element === undefined ? [] : [{ id: `member:${use.elementId}`, kind: "member", element, label: labelOf(element, []), use }];
  }),
  ...tableUses.value.map((use): UseItem => ({ id: `${use.table}.${use.column}`, kind: "table", use, column: columnLabelOf(use) })),
]);

function lineLabelOf(use: PlacedUse) {
  const body = use.kind === "function" ? sheetStore.findFunction(use.function)?.body : undefined;
  return body === undefined ? "" : t("uses.line", { line: lineNumberAt(body, use.expressionStart) });
}

function columnLabelOf(use: TableCellUse) {
  const column = sheetStore.findTable(use.table)?.columns.find((candidate) => candidate.key === use.column);
  return column === undefined || column.label === "" ? use.column : column.label;
}

function contentOf(element: SheetElement) {
  if (element.type === "text" || element.type === "label") {
    return element.content;
  }
  return element.type === "button" ? element.label : String(sheetStore.values[element.id] ?? "");
}

function labelOf(element: SheetElement, uses: readonly ElementUse[]): Label {
  if (isNamedElement(element) && element.name !== "") {
    return { text: element.name, highlights: [] };
  }
  const content = contentOf(element);
  const start = content.search(/\S/);
  if (start === -1) {
    return { text: t(`elements.types.${element.type}`), highlights: [] };
  }
  const lineEnd = content.indexOf("\n", start);
  const text = content.slice(start, lineEnd === -1 ? undefined : lineEnd).trimEnd();
  const highlights = uses.filter((use) => use.field === "content").map((use) => shiftSpan(use.span, start));
  return { text, highlights };
}

function shiftSpan(span: Span, offset: number): Span {
  return { start: span.start - offset, end: span.end - offset };
}

function placeOf(element: SheetElement, use: ElementUse) {
  if (use.controlOption !== undefined) {
    const { option, control } = use.controlOption;
    return option === undefined ? t("uses.controlOptions", { name: control }) : t("uses.controlOption", { option, name: control });
  }
  const option = element.type === "choice" ? element.options.find((candidate) => optionLabelField(candidate.id) === use.field) : undefined;
  if (option !== undefined) {
    return t("uses.option", { key: option.key });
  }
  const parameter = argumentParameterOf(use.field);
  return parameter === undefined ? t(`uses.fields.${use.field}`) : t("uses.argument", { name: parameter });
}

function toggleLabel(item: UseItem) {
  if (item.kind === "group") {
    return t("uses.showOccurrences", { element: t("uses.group", { name: item.group }) });
  }
  if (item.kind === "function") {
    return t("uses.showOccurrences", { element: t("uses.function", { name: item.name }) });
  }
  return item.kind === "element" ? t("uses.showOccurrences", { element: item.label.text }) : "";
}

function locateUse(use: Use | undefined) {
  switch (use?.kind) {
    case "element":
      void locate({ elementId: use.elementId, field: use.field, caret: use.span.end });
      break;
    case "group":
      locateGroup(use.group);
      break;
    case "member":
      void showElements([use.elementId], "design");
      break;
    case "table":
      tables.showCells(use.table, use.column, use.rows);
      break;
    case "function":
      locateFunction(use.function, use.span.end);
      break;
    case undefined:
      break;
  }
}
</script>

<template>
  <TreeList class="uses-tree" :items="items" :toggle-label="toggleLabel">
    <template #item="{ item }">
      <span v-if="item.kind === 'element'" class="uses-tree__entry">
        <component :is="elementIcons[item.element.type]" class="uses-tree__icon" :aria-label="t(`elements.types.${item.element.type}`)" role="img" />
        <HighlightedText class="uses-tree__label" :text="item.label.text" :highlights="item.label.highlights" />
        <span class="uses-tree__count">{{ t("uses.occurrences", { count: item.uses.length }, item.uses.length) }}</span>
        <span class="uses-tree__locate">
          <IconButton :icon="IconLocate" :label="t('uses.show', { element: item.label.text })" size="sm" @click="locateUse(item.uses[0])" />
        </span>
        <button type="button" class="uses-tree__tap" :aria-label="t('uses.show', { element: item.label.text })" @click="locateUse(item.uses[0])" />
      </span>
      <span v-else-if="item.kind === 'group'" class="uses-tree__entry">
        <IconGroup class="uses-tree__icon" :aria-label="t('uses.groupIcon')" role="img" />
        <code class="uses-tree__label">{{ item.group }}</code>
        <span v-if="item.uses.length > 1" class="uses-tree__count">{{ t("uses.occurrences", { count: item.uses.length }, item.uses.length) }}</span>
        <span v-else class="uses-tree__place">{{ t("uses.fields.visibleWhen") }}</span>
        <span class="uses-tree__locate">
          <IconButton
            :icon="IconLocate"
            :label="t('uses.show', { element: t('uses.group', { name: item.group }) })"
            size="sm"
            @click="locateUse(item.uses[0])"
          />
        </span>
        <button
          type="button"
          class="uses-tree__tap"
          :aria-label="t('uses.show', { element: t('uses.group', { name: item.group }) })"
          @click="locateUse(item.uses[0])"
        />
      </span>
      <span v-else-if="item.kind === 'function'" class="uses-tree__entry">
        <IconSquareFunction class="uses-tree__icon" :aria-label="t('uses.functionIcon')" role="img" />
        <code class="uses-tree__label">{{ item.name }}</code>
        <span v-if="item.uses.length > 1" class="uses-tree__count">{{ t("uses.occurrences", { count: item.uses.length }, item.uses.length) }}</span>
        <span v-else-if="item.uses[0] !== undefined" class="uses-tree__place">{{ lineLabelOf(item.uses[0]) }}</span>
        <span class="uses-tree__locate">
          <IconButton
            :icon="IconLocate"
            :label="t('uses.show', { element: t('uses.function', { name: item.name }) })"
            size="sm"
            @click="locateUse(item.uses[0])"
          />
        </span>
        <button
          type="button"
          class="uses-tree__tap"
          :aria-label="t('uses.show', { element: t('uses.function', { name: item.name }) })"
          @click="locateUse(item.uses[0])"
        />
      </span>
      <span v-else-if="item.kind === 'member'" class="uses-tree__entry">
        <component :is="elementIcons[item.element.type]" class="uses-tree__icon" :aria-label="t(`elements.types.${item.element.type}`)" role="img" />
        <span class="uses-tree__label">{{ item.label.text }}</span>
        <span class="uses-tree__locate">
          <IconButton :icon="IconLocate" :label="t('uses.show', { element: item.label.text })" size="sm" @click="locateUse(item.use)" />
        </span>
        <button type="button" class="uses-tree__tap" :aria-label="t('uses.show', { element: item.label.text })" @click="locateUse(item.use)" />
      </span>
      <span v-else-if="item.kind === 'table'" class="uses-tree__entry">
        <IconTable class="uses-tree__icon" :aria-label="t('uses.table')" role="img" />
        <span class="uses-tree__label">{{ item.use.table }}</span>
        <span class="uses-tree__place">{{ t("uses.tableCells", { column: item.column, count: item.use.rows.length }, item.use.rows.length) }}</span>
        <span class="uses-tree__locate">
          <IconButton :icon="IconLocate" :label="t('uses.show', { element: item.use.table })" size="sm" @click="locateUse(item.use)" />
        </span>
        <button type="button" class="uses-tree__tap" :aria-label="t('uses.show', { element: item.use.table })" @click="locateUse(item.use)" />
      </span>
      <span v-else class="uses-tree__entry">
        <span class="uses-tree__place">{{ item.place }}</span>
        <code class="uses-tree__expression"><HighlightedText :text="item.use.expression" :highlights="item.highlights" /></code>
        <span class="uses-tree__locate">
          <IconButton :icon="IconLocate" :label="t('uses.showOccurrence', { place: item.place })" size="sm" @click="locateUse(item.use)" />
        </span>
        <button type="button" class="uses-tree__tap" :aria-label="t('uses.showOccurrence', { place: item.place })" @click="locateUse(item.use)" />
      </span>
    </template>
  </TreeList>
</template>

<style lang="scss" scoped>
.uses-tree {
  font-size: var(--font-size-sm);
}

.uses-tree__entry {
  @include flex(row, flex-start, center, var(--space-xs));
  position: relative;
  flex: 1 1 auto;
  align-self: stretch;
  min-width: 0;
}

// Locating is the only action of an entry: on phones a button covering the whole entry replaces the locate button,
// so a tap anywhere on the entry locates it.
.uses-tree__locate {
  display: none;

  @include respond-to(sm) {
    display: contents;
  }
}

.uses-tree__tap {
  @include stretched-button;

  @include respond-to(sm) {
    display: none;
  }
}

.uses-tree__icon {
  @include icon-size(var(--icon-size-sm));
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.uses-tree__label,
.uses-tree__expression {
  @include truncate;
  flex: 1 1 auto;
  min-width: 0;
}

.uses-tree__count,
.uses-tree__place {
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.uses-tree__count {
  font-size: var(--font-size-xs);
}

.uses-tree__expression {
  font-family: var(--font-family-mono);
}
</style>
