<script lang="ts" setup>
import { computed, ref, useId } from "vue";
import { useI18n } from "vue-i18n";

import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import { elementIcons } from "@/components/sheet/element-icons";
import DisclosureButton from "@/components/ui/DisclosureButton.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { useLocate, type LocateTarget } from "@/composables/use-locate";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { formatValue } from "@/script";
import { useScriptStore, type VariableOrigin } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconLocate from "~icons/lucide/locate";

const { t } = useI18n();
const script = useScriptStore();
const sheetStore = useSheetStore();
const errorMessage = useScriptErrorMessage();
const { locate } = useLocate();
const id = useId();

const expanded = ref(new Set<string>());

const rows = computed(() =>
  script.variableEntries.map((entry) => ({
    name: entry.name,
    value: entry.result.ok ? formatValue(entry.result.value) : undefined,
    error: entry.result.ok ? undefined : errorMessage(entry.result.error),
    source: entry.origin === undefined ? "" : sourceLabel(entry.origin),
    sourceType: entry.origin === undefined ? undefined : sheetStore.findElement(entry.origin.elementId)?.type,
    sourceTarget: entry.origin === undefined ? undefined : sourceTarget(entry.origin),
    uses: entry.uses,
  })),
);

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

function setExpanded(name: string, open: boolean) {
  const next = new Set(expanded.value);
  if (open) {
    next.add(name);
  } else {
    next.delete(name);
  }
  expanded.value = next;
}

function usesId(name: string) {
  return `${id}-${name}`;
}
</script>

<template>
  <p v-if="rows.length === 0" class="variables-tab__empty">{{ t("variablesTab.empty") }}</p>
  <div v-else class="variables-tab">
    <table class="variables-tab__table">
      <thead>
        <tr>
          <th scope="col">{{ t("variablesTab.name") }}</th>
          <th scope="col">{{ t("variablesTab.value") }}</th>
          <th scope="col">{{ t("variablesTab.source") }}</th>
          <th scope="col" class="variables-tab__uses-heading">{{ t("variablesTab.uses") }}</th>
        </tr>
      </thead>
      <tbody>
        <template v-for="row in rows" :key="row.name">
          <tr :class="{ 'variables-tab__row--expanded': expanded.has(row.name) }">
            <th scope="row" class="variables-tab__name">{{ row.name }}</th>
            <td>
              <span v-if="row.error" class="variables-tab__error">{{ row.error }}</span>
              <output v-else class="variables-tab__value">{{ row.value }}</output>
            </td>
            <td>
              <span class="variables-tab__source">
                <component :is="elementIcons[row.sourceType]" v-if="row.sourceType" class="variables-tab__source-icon" aria-hidden="true" />
                <span class="variables-tab__source-text">{{ row.source }}</span>
                <IconButton
                  v-if="row.sourceTarget"
                  :icon="IconLocate"
                  :label="t('variablesTab.showSource', { name: row.name })"
                  size="sm"
                  @click="locate(row.sourceTarget)"
                />
              </span>
            </td>
            <td class="variables-tab__uses">
              <DisclosureButton
                v-if="row.uses.length > 0"
                :expanded="expanded.has(row.name)"
                :text="String(row.uses.length)"
                :label="t('variablesTab.showUses', { name: row.name, count: row.uses.length }, row.uses.length)"
                :controls="usesId(row.name)"
                @update:expanded="setExpanded(row.name, $event)"
              />
              <span v-else class="variables-tab__no-uses" :aria-label="t('variablesTab.noUses')">0</span>
            </td>
          </tr>
          <tr v-if="expanded.has(row.name)" :id="usesId(row.name)" class="variables-tab__uses-row">
            <td colspan="4">
              <UsesTree class="variables-tab__uses-tree" :uses="row.uses" />
            </td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>

<style lang="scss" scoped>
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
    padding: var(--space-2xs) var(--space-xs);
    border-bottom: 1px solid var(--color-border);
    text-align: start;
    vertical-align: middle;
  }

  // The header row sticks below the tab bar. Sticky cells lose their collapsed border, so the line is a shadow.
  thead th {
    position: sticky;
    z-index: 1;
    top: calc(var(--sticky-top, 0px) + var(--app-tabs-height, 0px));
    border-bottom: none;
    background: var(--color-surface);
    box-shadow: inset 0 -1px var(--color-border);
    color: var(--color-text-muted);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold);
  }
}

.variables-tab__row--expanded > * {
  border-bottom-color: transparent;
}

.variables-tab__name,
.variables-tab__value {
  font-family: var(--font-family-mono);
  font-weight: var(--font-weight-regular);
}

.variables-tab__name {
  white-space: nowrap;
}

.variables-tab__value {
  overflow-wrap: anywhere;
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
  @include visually-hidden;

  @include respond-to(sm) {
    position: static;
    width: auto;
    height: auto;
    overflow: visible;
    clip-path: none;
    white-space: normal;
    margin-inline-end: auto;
  }
}

.variables-tab__uses-heading,
.variables-tab__uses {
  width: 1%;
  text-align: end;
  white-space: nowrap;
}

// A count without uses takes the place of the toggle's number, so all counts line up.
.variables-tab__no-uses {
  display: inline-flex;
  align-items: center;
  height: var(--control-height-sm);
  padding-inline: var(--space-xs) calc(var(--space-2xs) * 2 + var(--icon-size-sm));
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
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
