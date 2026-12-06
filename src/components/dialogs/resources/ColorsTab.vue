<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import ColorRow from "@/components/dialogs/resources/ColorRow.vue";
import EditColorDialog from "@/components/dialogs/resources/EditColorDialog.vue";
import UnknownResourceGroup from "@/components/dialogs/resources/UnknownResourceGroup.vue";
import AppButton from "@/components/ui/AppButton.vue";
import ReorderHandle from "@/components/ui/ReorderHandle.vue";
import { useExpandedKeys } from "@/composables/use-expanded-keys";
import { useResourceHighlight } from "@/composables/use-resource-highlight";
import { fuzzySearch } from "@/model/fuzzy-search";
import { customColors, themeColors } from "@/model/sheet-colors";
import { useColorStore } from "@/stores/color-store";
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
const colors = useColorStore();
const script = useScriptStore();
const renames = useResourceRenameStore();
const root = useTemplateRef("root");
const { isExpanded, setExpanded } = useExpandedKeys();

const custom = computed(() => customColors(sheetStore.colors));
const themeMatches = computed(() => fuzzySearch(themeColors(sheetStore.colors), props.query, (color) => color.key));
const customMatches = computed(() => fuzzySearch(custom.value, props.query, (color) => color.key));
const unknownMatches = computed(() => fuzzySearch(script.unknownColors, props.query, (entry) => entry.key));
const searching = computed(() => props.query.trim() !== "");

useResourceHighlight(root, () => props.highlight);
</script>

<template>
  <div ref="root" class="colors-tab">
    <p v-if="themeMatches.length + customMatches.length + unknownMatches.length === 0" class="colors-tab__empty">
      {{ t("colorsTab.noMatches", { query: query.trim() }) }}
    </p>
    <ul v-if="themeMatches.length > 0" class="colors-tab__list" :aria-label="t('colorsTab.themeColors')">
      <ColorRow
        v-for="{ item: color, highlights } in themeMatches"
        :key="color.key"
        :color="color"
        :highlights="highlights"
        :uses="colors.usesOf(color.key)"
        :expanded="isExpanded(color.key)"
        :data-resource-key="color.key"
        @update:expanded="setExpanded(color.key, $event)"
        @edit="colors.edit(color.key)"
      />
    </ul>
    <ol v-if="customMatches.length > 0" class="colors-tab__list" :aria-label="t('colorsTab.otherColors')">
      <ColorRow
        v-for="({ item: color, highlights }, index) in customMatches"
        :key="color.key"
        :color="color"
        :highlights="highlights"
        :uses="colors.usesOf(color.key)"
        :expanded="isExpanded(color.key)"
        :data-resource-key="color.key"
        data-reorder-item
        @update:expanded="setExpanded(color.key, $event)"
        @edit="colors.edit(color.key)"
      >
        <template v-if="!searching" #actions>
          <ReorderHandle :index="index" :count="custom.length" :label="color.key" @move="colors.move(color.key, $event)" />
        </template>
      </ColorRow>
    </ol>
    <AppButton class="colors-tab__add" :icon="IconPlus" @click="colors.add()">{{ t("colorsTab.add") }}</AppButton>
    <UnknownResourceGroup
      :title="t('colorsTab.unknown')"
      :matches="unknownMatches"
      :open-label="(key) => t('colorsTab.addUnknown', { key })"
      @open="colors.add($event)"
      @rename="renames.start('colors', $event)"
    />
    <EditColorDialog />
  </div>
</template>

<style lang="scss" scoped>
// The theme colors first (pinned, in their fixed order), then the other colors in their own order. While a search
// term is set, the best matches come first and the colors cannot be reordered.
.colors-tab {
  @include flex(column, flex-start, stretch, var(--space-md));
}

.colors-tab__empty {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.colors-tab__list {
  @include flex(column, flex-start, stretch);
}

.colors-tab__add {
  align-self: flex-start;
}
</style>
