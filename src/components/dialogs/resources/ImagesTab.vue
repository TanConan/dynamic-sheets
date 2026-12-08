<script lang="ts" setup>
import { useDropZone } from "@vueuse/core";
import { computed, nextTick, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import EditImageDialog from "@/components/dialogs/resources/EditImageDialog.vue";
import ImageRow from "@/components/dialogs/resources/ImageRow.vue";
import UnknownResourceGroup from "@/components/dialogs/resources/UnknownResourceGroup.vue";
import AppButton from "@/components/ui/AppButton.vue";
import ReorderHandle from "@/components/ui/ReorderHandle.vue";
import { useExpandedKeys } from "@/composables/use-expanded-keys";
import { highlightIn, useHighlight } from "@/composables/use-highlight";
import { fuzzySearch } from "@/model/fuzzy-search";
import { useImageStore } from "@/stores/image-store";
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
const images = useImageStore();
const script = useScriptStore();
const renames = useResourceRenameStore();
const root = useTemplateRef("root");
const { isExpanded, setExpanded } = useExpandedKeys();

const matches = computed(() =>
  fuzzySearch(
    sheetStore.images,
    props.query,
    (image) => image.key,
    (image) => (image.description === "" ? [] : [image.description]),
  ),
);
const unknownMatches = computed(() => fuzzySearch(script.unknownResources.image, props.query, (entry) => entry.key));
const searching = computed(() => props.query.trim() !== "");

const { isOverDropZone } = useDropZone(root, {
  checkValidity: (items) => [...items].some((item) => item.kind === "file"),
  onDrop: (files) => void addDropped(files ?? []),
});

async function addDropped(files: readonly File[]) {
  const added = await images.addFiles(files);
  await nextTick();
  if (root.value !== null) {
    highlightIn(root.value, added);
  }
}

useHighlight(root, () => props.highlight);
</script>

<template>
  <div ref="root" class="images-tab" :class="{ 'images-tab--dropping': isOverDropZone }">
    <p v-if="searching && matches.length + unknownMatches.length === 0" class="images-tab__hint">
      {{ t("imagesTab.noMatches", { query: query.trim() }) }}
    </p>
    <p v-else-if="sheetStore.images.length === 0" class="images-tab__hint">{{ t("imagesTab.hint", { example: "${#image.key}" }) }}</p>
    <ol v-if="matches.length > 0" class="images-tab__list">
      <ImageRow
        v-for="({ item: image, highlights }, index) in matches"
        :key="image.key"
        :image="image"
        :highlights="highlights"
        :uses="images.usesOf(image.key)"
        :expanded="isExpanded(image.key)"
        :data-highlight-key="image.key"
        data-reorder-item
        @update:expanded="setExpanded(image.key, $event)"
        @open="images.edit(image.key)"
      >
        <template v-if="!searching" #actions>
          <ReorderHandle :index="index" :count="sheetStore.images.length" :label="image.key" @move="images.move(image.key, $event)" />
        </template>
      </ImageRow>
    </ol>
    <AppButton class="images-tab__add" :icon="IconPlus" @click="images.startAdding()">{{ t("imagesTab.add") }}</AppButton>
    <UnknownResourceGroup
      :title="t('imagesTab.unknown')"
      :matches="unknownMatches"
      :open-label="(key) => t('imagesTab.addUnknown', { key })"
      @open="images.startAdding($event)"
      @rename="renames.start('images', $event)"
    />
    <EditImageDialog host="resources" />
  </div>
</template>

<style lang="scss" scoped>
// The sheet's images in their own order with "Add image", then the unknown images. While a search term is set (it
// matches keys and descriptions), the best matches come first and the images cannot be reordered. Image files dropped
// anywhere on the tab are added at once.
.images-tab {
  @include flex(column, flex-start, stretch, var(--space-lg));
  border-radius: var(--radius-md);

  &--dropping {
    outline: 2px dashed var(--color-primary);
    outline-offset: calc(-1 * var(--space-2xs));
    background: color-mix(in srgb, var(--color-primary) 6%, transparent);
  }
}

.images-tab__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.images-tab__list {
  @include flex(column, flex-start, stretch);
}

.images-tab__add {
  align-self: flex-start;
}
</style>
