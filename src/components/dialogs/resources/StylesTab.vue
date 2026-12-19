<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import EditStyleDialog from "@/components/dialogs/resources/EditStyleDialog.vue";
import StyleRow from "@/components/dialogs/resources/StyleRow.vue";
import UnknownResourceGroup from "@/components/dialogs/resources/UnknownResourceGroup.vue";
import AppButton from "@/components/ui/AppButton.vue";
import ReorderHandle from "@/components/ui/ReorderHandle.vue";
import { useExpandedKeys } from "@/composables/use-expanded-keys";
import { useHighlight } from "@/composables/use-highlight";
import { fuzzySearch } from "@/model/fuzzy-search";
import { builtInStyles, customStyles } from "@/model/sheet-styles";
import { useResourceRenameStore } from "@/stores/resource-rename-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useStyleStore } from "@/stores/style-store";
import IconPlus from "~icons/lucide/plus";

const props = defineProps<{
  query: string;
  highlight?: readonly string[];
}>();

const { t } = useI18n();
const sheetStore = useSheetStore();
const styles = useStyleStore();
const script = useScriptStore();
const renames = useResourceRenameStore();
const root = useTemplateRef("root");
const { isExpanded, setExpanded } = useExpandedKeys();

const custom = computed(() => customStyles(sheetStore.styles));
const builtInMatches = computed(() => fuzzySearch(builtInStyles(sheetStore.styles), props.query, (style) => style.key));
const customMatches = computed(() => fuzzySearch(custom.value, props.query, (style) => style.key));
const unknownMatches = computed(() => fuzzySearch(script.unknownResources.style, props.query, (entry) => entry.key));
const searching = computed(() => props.query.trim() !== "");

useHighlight(root, () => props.highlight);
</script>

<template>
  <div ref="root" class="styles-tab">
    <p v-if="searching && builtInMatches.length + customMatches.length + unknownMatches.length === 0" class="styles-tab__hint">
      {{ t("stylesTab.noMatches", { query: query.trim() }) }}
    </p>
    <ul v-if="builtInMatches.length > 0" class="styles-tab__list" :aria-label="t('stylesTab.builtInStyles')">
      <StyleRow
        v-for="{ item: sheetStyle, highlights } in builtInMatches"
        :key="sheetStyle.key"
        :sheet-style="sheetStyle"
        :highlights="highlights"
        :uses="styles.usesOf(sheetStyle.key)"
        :errors="script.styleErrorsOf(sheetStyle.key)"
        :expanded="isExpanded(sheetStyle.key)"
        :data-highlight-key="sheetStyle.key"
        @update:expanded="setExpanded(sheetStyle.key, $event)"
        @open="styles.edit(sheetStyle.key)"
      />
    </ul>
    <ol v-if="customMatches.length > 0" class="styles-tab__list" :aria-label="t('stylesTab.otherStyles')">
      <StyleRow
        v-for="({ item: sheetStyle, highlights }, index) in customMatches"
        :key="sheetStyle.key"
        :sheet-style="sheetStyle"
        :highlights="highlights"
        :uses="styles.usesOf(sheetStyle.key)"
        :errors="script.styleErrorsOf(sheetStyle.key)"
        :expanded="isExpanded(sheetStyle.key)"
        :data-highlight-key="sheetStyle.key"
        data-reorder-item
        @update:expanded="setExpanded(sheetStyle.key, $event)"
        @open="styles.edit(sheetStyle.key)"
      >
        <template v-if="!searching" #actions>
          <ReorderHandle :index="index" :count="custom.length" :label="sheetStyle.key" @move="styles.move(sheetStyle.key, $event)" />
        </template>
      </StyleRow>
    </ol>
    <AppButton class="styles-tab__add" :icon="IconPlus" @click="styles.add()">{{ t("stylesTab.add") }}</AppButton>
    <UnknownResourceGroup
      :title="t('stylesTab.unknown')"
      :matches="unknownMatches"
      :open-label="(key) => t('stylesTab.addUnknown', { key })"
      @open="styles.add($event)"
      @rename="renames.start('styles', $event)"
    />
    <EditStyleDialog />
  </div>
</template>

<style lang="scss" scoped>
// The built-in styles first (pinned, in their fixed order), then the sheet's own styles in their order with "Add style",
// then the unknown styles. While a search term is set, the best matches come first and the styles cannot be reordered.
.styles-tab {
  @include flex(column, flex-start, stretch, var(--space-lg));
}

.styles-tab__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.styles-tab__list {
  @include flex(column, flex-start, stretch);
}

.styles-tab__add {
  align-self: flex-start;
}
</style>
