<script lang="ts" setup>
import { computed, useId, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import UnknownResourceGroup from "@/components/dialogs/resources/UnknownResourceGroup.vue";
import UsesToggle from "@/components/dialogs/resources/UsesToggle.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import { elementIcons } from "@/components/sheet/element-icons";
import RenderedValue from "@/components/sheet/RenderedValue.vue";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import IconButton from "@/components/ui/IconButton.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import PopoverMenu from "@/components/ui/PopoverMenu.vue";
import { useExpandedKeys } from "@/composables/use-expanded-keys";
import { useLocate, type LocateTarget } from "@/composables/use-locate";
import { useHighlight } from "@/composables/use-highlight";
import { useRenderedColor } from "@/composables/use-rendered-color";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { fuzzySearch } from "@/model/fuzzy-search";
import { formatValue, isRichString } from "@/script";
import { useScriptStore, type VariableOrigin } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useResourceRenameStore } from "@/stores/resource-rename-store";
import IconLocate from "~icons/lucide/locate";
import IconPencil from "~icons/lucide/pencil";

const props = defineProps<{
  query: string;
  highlight?: readonly string[];
}>();

const { t } = useI18n();
const script = useScriptStore();
const sheetStore = useSheetStore();
const renames = useResourceRenameStore();
const errorMessage = useScriptErrorMessage();
const { colorVariables } = useRenderedColor();
const { locate } = useLocate();
const id = useId();
const root = useTemplateRef("root");

const { isExpanded, setExpanded } = useExpandedKeys();

const rows = computed(() =>
  script.variableEntries.map((entry) => ({
    name: entry.name,
    value: entry.result.ok ? entry.result.value : undefined,
    error: entry.result.ok ? undefined : errorMessage(entry.result.error),
    source: entry.origin === undefined ? "" : sourceLabel(entry.origin),
    sourceType: entry.origin === undefined ? undefined : sheetStore.findElement(entry.origin.elementId)?.type,
    sourceTarget: entry.origin === undefined ? undefined : sourceTarget(entry.origin),
    uses: entry.uses,
  })),
);

const matches = computed(() => fuzzySearch(rows.value, props.query, (row) => row.name));
const unknownMatches = computed(() => fuzzySearch(script.unknownVariables, props.query, (entry) => entry.key));
const isEmpty = computed(() => rows.value.length === 0 && script.unknownVariables.length === 0);

function sourceLabel(origin: VariableOrigin) {
  const element = sheetStore.findElement(origin.elementId);
  const type = element === undefined ? "" : t(`elements.types.${element.type}`);
  return origin.kind === "declaration" ? t("variablesTab.declaredIn", { type }) : type;
}

function sourceTarget(origin: VariableOrigin): LocateTarget {
  return origin.kind === "declaration"
    ? { elementId: origin.elementId, field: "content", caret: origin.valueSpan.end }
    : { elementId: origin.elementId, field: "name" };
}

function rename(name: string) {
  renames.start("variables", name);
}

useHighlight(root, () => props.highlight);

function usesId(name: string) {
  return `${id}-${name}`;
}
</script>

<template>
  <div ref="root" class="variables-tab">
    <p v-if="isEmpty" class="variables-tab__empty">{{ t("variablesTab.empty") }}</p>
    <p v-else-if="matches.length + unknownMatches.length === 0" class="variables-tab__empty">
      {{ t("variablesTab.noMatches", { query: query.trim() }) }}
    </p>
    <table v-if="matches.length > 0" class="variables-tab__table">
      <thead>
        <tr>
          <th scope="col">{{ t("variablesTab.name") }}</th>
          <th scope="col">{{ t("variablesTab.value") }}</th>
          <th scope="col">{{ t("variablesTab.source") }}</th>
          <th scope="col" class="variables-tab__uses-heading">{{ t("variablesTab.uses") }}</th>
        </tr>
      </thead>
      <tbody>
        <template v-for="{ item: row, highlights } in matches" :key="row.name">
          <tr class="variables-tab__row" :class="{ 'variables-tab__row--expanded': isExpanded(row.name) }" :data-highlight-key="row.name">
            <th scope="row" class="variables-tab__name">
              <HighlightedText class="variables-tab__name-text" :title="row.name" :text="row.name" :highlights="highlights" />
              <PopoverMenu>
                <template #trigger="{ trigger }">
                  <button v-bind="trigger" type="button" class="variables-tab__row-menu" :aria-label="t('variablesTab.actions', { name: row.name })" />
                </template>
                <MenuItem v-if="row.sourceTarget" :icon="IconLocate" @select="locate(row.sourceTarget)">{{ t("variablesTab.showSourceAction") }}</MenuItem>
                <MenuItem :icon="IconPencil" @select="rename(row.name)">{{ t("variablesTab.renameAction") }}</MenuItem>
              </PopoverMenu>
            </th>
            <td>
              <span v-if="row.error" class="variables-tab__error">{{ row.error }}</span>
              <output v-else-if="row.value !== undefined && isRichString(row.value)" class="variables-tab__rendered" :style="colorVariables">
                <RenderedValue :parts="row.value.parts" />
              </output>
              <output v-else-if="row.value !== undefined" class="variables-tab__value">{{ formatValue(row.value) }}</output>
            </td>
            <td>
              <span class="variables-tab__source">
                <component :is="elementIcons[row.sourceType]" v-if="row.sourceType" class="variables-tab__source-icon" aria-hidden="true" />
                <span class="variables-tab__source-text">{{ row.source }}</span>
                <span class="variables-tab__actions">
                  <IconButton
                    v-if="row.sourceTarget"
                    :icon="IconLocate"
                    :label="t('variablesTab.showSource', { name: row.name })"
                    size="sm"
                    @click="locate(row.sourceTarget)"
                  />
                  <IconButton :icon="IconPencil" :label="t('variablesTab.rename', { name: row.name })" size="sm" @click="rename(row.name)" />
                </span>
              </span>
            </td>
            <td class="variables-tab__uses">
              <UsesToggle
                :name="row.name"
                :count="row.uses.length"
                :controls="usesId(row.name)"
                :expanded="isExpanded(row.name)"
                @update:expanded="setExpanded(row.name, $event)"
              />
            </td>
          </tr>
          <tr v-if="isExpanded(row.name)" :id="usesId(row.name)" class="variables-tab__uses-row">
            <td colspan="4">
              <UsesTree class="variables-tab__uses-tree" :uses="row.uses" />
            </td>
          </tr>
        </template>
      </tbody>
    </table>
    <UnknownResourceGroup
      :title="t('variablesTab.unknown')"
      :matches="unknownMatches"
      :open-label="(name) => t('variablesTab.rename', { name })"
      @open="rename"
      @rename="rename"
    />
  </div>
</template>

<style lang="scss" scoped>
// The table always fits the dialog: on phones long names are truncated (`cqi` of this container) and the actions of
// a row move into a menu that a tap anywhere on the row opens.
.variables-tab {
  @include flex(column, flex-start, stretch, var(--space-lg));
  container-type: inline-size;
}

.variables-tab__empty {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.variables-tab__table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-sm);

  th,
  td {
    padding: var(--space-2xs);

    @include respond-to(sm) {
      padding-inline: var(--space-xs);
    }
    border-bottom: 1px solid var(--color-border);
    text-align: start;
    vertical-align: middle;
  }

  // The header row sticks below the tab bar. Sticky cells lose their collapsed border, so the line is a shadow.
  thead th {
    position: sticky;
    z-index: 2;
    top: var(--app-tabs-height, 0px);
    border-bottom: none;
    background: var(--color-surface);
    box-shadow: inset 0 -1px var(--color-border);
    color: var(--color-text-muted);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold);
  }
}

.variables-tab__row {
  position: relative;

  &:has(:popover-open) > * {
    background: var(--color-surface-hover);
  }
}

.variables-tab__row--expanded > * {
  border-bottom-color: transparent;
}

// The menu button covers the whole row on phones; from `sm` on the row shows its actions as buttons instead.
.variables-tab__row-menu {
  @include stretched-button;

  @include respond-to(sm) {
    display: none;
  }
}

.variables-tab__name {
  font-weight: var(--font-weight-regular);
}

.variables-tab__name-text,
.variables-tab__value {
  font-family: var(--font-family-mono);
}

.variables-tab__name-text {
  @include truncate;
  display: block;
  max-width: 35cqi;

  @include respond-to(sm) {
    max-width: none;
  }
}

.variables-tab__value,
.variables-tab__rendered,
.variables-tab__error {
  overflow-wrap: anywhere;
}

// Text with markup, icons or swatches is shown like on the sheet, in the colors of the sheet. Its line breaks become
// spaces.
.variables-tab__rendered {
  white-space: normal;
}

.variables-tab__error {
  color: var(--color-danger);
}

// On phones the source shows only the type icon of its element (the text stays for screen readers).
.variables-tab__source {
  @include flex(row, flex-start, center, var(--space-xs));
  color: var(--color-text-muted);
}

.variables-tab__source-icon {
  @include icon-size(var(--icon-size-sm));
  flex-shrink: 0;
}

.variables-tab__source-text {
  @include visually-hidden-below(sm);

  @include respond-to(sm) {
    margin-inline-end: auto;
  }
}

.variables-tab__actions {
  display: none;

  @include respond-to(sm) {
    @include flex(row, flex-start, center, var(--space-2xs));
  }
}

.variables-tab__uses-heading,
.variables-tab__uses {
  width: 1%;
  text-align: end;
  white-space: nowrap;
}

// The uses of a variable unfold below its row, slightly tinted so they read as part of it. Their one-line entries
// never widen the table (`contain: inline-size`): they take the width the columns leave and truncate.
.variables-tab__uses-row > td {
  padding: var(--space-xs);
  background: var(--color-background);
}

.variables-tab__uses-tree {
  contain: inline-size;
}
</style>
