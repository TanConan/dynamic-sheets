<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import EditFunctionDialog from "@/components/dialogs/resources/EditFunctionDialog.vue";
import FunctionRow from "@/components/dialogs/resources/FunctionRow.vue";
import UnknownResourceGroup from "@/components/dialogs/resources/UnknownResourceGroup.vue";
import AppButton from "@/components/ui/AppButton.vue";
import ReorderHandle from "@/components/ui/ReorderHandle.vue";
import { useExpandedKeys } from "@/composables/use-expanded-keys";
import { useHighlight } from "@/composables/use-highlight";
import { fuzzySearch } from "@/model/fuzzy-search";
import { useFunctionStore } from "@/stores/function-store";
import { useResourceRenameStore } from "@/stores/resource-rename-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconPlus from "~icons/lucide/plus";

const props = defineProps<{
  query: string;
  highlight?: readonly string[];
}>();

const { t } = useI18n();
const sheetStore = useSheetStore();
const functions = useFunctionStore();
const script = useScriptStore();
const renames = useResourceRenameStore();
const root = useTemplateRef("root");
const { isExpanded, setExpanded } = useExpandedKeys();

const matches = computed(() =>
  fuzzySearch(
    sheetStore.functions,
    props.query,
    (sheetFunction) => sheetFunction.name,
    (sheetFunction) => (sheetFunction.description === "" ? [] : [sheetFunction.description]),
  ),
);
const unknownMatches = computed(() => fuzzySearch(script.unknownFunctions, props.query, (entry) => entry.key));
const searching = computed(() => props.query.trim() !== "");

useHighlight(root, () => props.highlight);
</script>

<template>
  <div ref="root" class="functions-tab">
    <p v-if="searching && matches.length + unknownMatches.length === 0" class="functions-tab__hint">
      {{ t("functionsTab.noMatches", { query: query.trim() }) }}
    </p>
    <p v-else-if="sheetStore.functions.length === 0" class="functions-tab__hint">{{ t("functionsTab.hint") }}</p>
    <ol v-if="matches.length > 0" class="functions-tab__list">
      <FunctionRow
        v-for="({ item: sheetFunction, highlights }, index) in matches"
        :key="sheetFunction.name"
        :sheet-function="sheetFunction"
        :highlights="highlights"
        :uses="functions.usesOf(sheetFunction.name)"
        :broken="script.functionErrorsOf(sheetFunction.name).length > 0"
        :expanded="isExpanded(sheetFunction.name)"
        :data-highlight-key="sheetFunction.name"
        data-reorder-item
        @update:expanded="setExpanded(sheetFunction.name, $event)"
        @open="functions.edit(sheetFunction.name)"
      >
        <template v-if="!searching" #actions>
          <ReorderHandle :index="index" :count="sheetStore.functions.length" :label="sheetFunction.name" @move="functions.move(sheetFunction.name, $event)" />
        </template>
      </FunctionRow>
    </ol>
    <AppButton class="functions-tab__add" :icon="IconPlus" @click="functions.add()">{{ t("functionsTab.add") }}</AppButton>
    <UnknownResourceGroup
      :title="t('functionsTab.unknown')"
      :matches="unknownMatches"
      :open-label="(name) => t('functionsTab.addUnknown', { name })"
      @open="functions.add($event)"
      @rename="renames.start('functions', $event)"
    />
    <EditFunctionDialog />
  </div>
</template>

<style lang="scss" scoped>
// The sheet's functions in their own order with "Add function", then the unknown functions. While a search term is set
// (it matches names and descriptions), the best matches come first and the functions cannot be reordered.
.functions-tab {
  @include flex(column, flex-start, stretch, var(--space-lg));
}

.functions-tab__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.functions-tab__list {
  @include flex(column, flex-start, stretch);
}

.functions-tab__add {
  align-self: flex-start;
}
</style>
