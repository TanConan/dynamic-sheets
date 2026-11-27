<script lang="ts" setup>
import { computed, nextTick } from "vue";
import { useI18n } from "vue-i18n";

import { findElementNode, flashElement } from "@/components/sheet/sheet-dom";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { formatValue } from "@/script";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore, type VariableOrigin } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconLocate from "~icons/lucide/locate";

const { t } = useI18n();
const dialogs = useDialogStore();
const script = useScriptStore();
const sheetStore = useSheetStore();
const editor = useEditorStore();
const design = useDesignStore();
const errorMessage = useScriptErrorMessage();

const open = computed({
  get: () => dialogs.isOpen("variables"),
  set: (value: boolean) => {
    if (!value) {
      dialogs.close();
    }
  },
});

const rows = computed(() =>
  script.variables
    .toSorted((a, b) => a.name.localeCompare(b.name))
    .map((variable) => {
      const origin = variable.definitions[0]?.origin;
      return {
        name: variable.name,
        value: variable.result.ok ? formatValue(variable.result.value) : undefined,
        error: variable.result.ok ? undefined : errorMessage(variable.result.error),
        source: origin === undefined ? "" : sourceLabel(origin),
        origin,
      };
    }),
);

function sourceLabel(origin: VariableOrigin) {
  const element = sheetStore.findElement(origin.elementId);
  const type = element === undefined ? "" : t(`elements.types.${element.type}`);
  return origin.kind === "declaration" ? t("variablesDialog.declaredIn", { type }) : type;
}

async function show(origin: VariableOrigin) {
  const { elementId } = origin;
  const element = sheetStore.findElement(elementId);
  dialogs.close();
  if (editor.mode === "design") {
    design.select(elementId);
  } else if (origin.kind === "declaration" && element?.type === "textarea") {
    editor.startEditing(element, origin.valueSpan.end);
  }
  await nextTick();
  findElementNode(elementId)?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
  if (editor.mode === "fill") {
    flashElement(elementId);
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('variablesDialog.title')" size="lg">
    <p v-if="rows.length === 0" class="variables-dialog__empty">{{ t("variablesDialog.empty") }}</p>
    <div v-else class="variables-dialog__scroller">
      <table class="variables-dialog__table">
        <thead>
          <tr>
            <th scope="col">{{ t("variablesDialog.name") }}</th>
            <th scope="col">{{ t("variablesDialog.value") }}</th>
            <th scope="col">{{ t("variablesDialog.source") }}</th>
            <th scope="col">
              <span class="variables-dialog__hidden">{{ t("variablesDialog.show") }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.name">
            <th scope="row" class="variables-dialog__name">{{ row.name }}</th>
            <td>
              <span v-if="row.error" class="variables-dialog__error">{{ row.error }}</span>
              <output v-else class="variables-dialog__value">{{ row.value }}</output>
            </td>
            <td class="variables-dialog__source">{{ row.source }}</td>
            <td>
              <IconButton
                v-if="row.origin"
                :icon="IconLocate"
                :label="t('variablesDialog.showElement', { name: row.name })"
                size="sm"
                @click="show(row.origin)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <template #footer>
      <AppButton variant="primary" @click="open = false">{{ t("common.done") }}</AppButton>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
.variables-dialog__empty {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.variables-dialog__scroller {
  overflow-x: auto;
}

.variables-dialog__table {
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

  thead th {
    color: var(--color-text-muted);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold);
  }
}

.variables-dialog__name,
.variables-dialog__value {
  font-family: var(--font-family-mono);
  font-weight: var(--font-weight-regular);
}

.variables-dialog__name {
  white-space: nowrap;
}

.variables-dialog__value {
  overflow-wrap: anywhere;
}

.variables-dialog__error {
  color: var(--color-danger);
}

.variables-dialog__source {
  color: var(--color-text-muted);
}

.variables-dialog__hidden {
  @include visually-hidden;
}
</style>
