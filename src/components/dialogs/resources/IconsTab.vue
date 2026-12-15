<script lang="ts" setup>
import { useDropZone } from "@vueuse/core";
import { computed, nextTick, useTemplateRef } from "vue";
import { I18nT, useI18n } from "vue-i18n";

import EditIconDialog from "@/components/dialogs/resources/EditIconDialog.vue";
import IconRow from "@/components/dialogs/resources/IconRow.vue";
import UnknownResourceGroup from "@/components/dialogs/resources/UnknownResourceGroup.vue";
import AppButton from "@/components/ui/AppButton.vue";
import ReorderHandle from "@/components/ui/ReorderHandle.vue";
import { useExpandedKeys } from "@/composables/use-expanded-keys";
import { highlightIn, useHighlight } from "@/composables/use-highlight";
import { BUILT_IN_ICONS, ICON_CATEGORIES } from "@/model/built-in-icons";
import { fuzzySearch } from "@/model/fuzzy-search";
import { useIconStore } from "@/stores/icon-store";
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
const icons = useIconStore();
const script = useScriptStore();
const renames = useResourceRenameStore();
const root = useTemplateRef("root");
const { isExpanded, setExpanded } = useExpandedKeys();

const builtInMatches = computed(() =>
  fuzzySearch(
    BUILT_IN_ICONS,
    props.query,
    (icon) => icon.key,
    (icon) => icon.tags,
  ),
);
const categories = computed(() =>
  ICON_CATEGORIES.map((category) => ({ category, matches: builtInMatches.value.filter((match) => match.item.category === category) })).filter(
    (group) => group.matches.length > 0,
  ),
);
const customMatches = computed(() => fuzzySearch(sheetStore.icons, props.query, (icon) => icon.key));
const unknownMatches = computed(() => fuzzySearch(script.unknownResources.icon, props.query, (entry) => entry.key));
const searching = computed(() => props.query.trim() !== "");

const { isOverDropZone } = useDropZone(root, {
  checkValidity: (items) => [...items].some((item) => item.kind === "file"),
  onDrop: (files) => void addDropped(files ?? []),
});

async function addDropped(files: readonly File[]) {
  const added = await icons.addFiles(files);
  await nextTick();
  if (root.value !== null) {
    highlightIn(root.value, added);
  }
}

useHighlight(root, () => props.highlight);
</script>

<template>
  <div ref="root" class="icons-tab" :class="{ 'icons-tab--dropping': isOverDropZone }">
    <p v-if="builtInMatches.length + customMatches.length + unknownMatches.length === 0" class="icons-tab__empty">
      {{ t("iconsTab.noMatches", { query: query.trim() }) }}
    </p>
    <section v-for="{ category, matches } in categories" :key="category" class="icons-tab__group">
      <h3 class="icons-tab__title">{{ t(`iconsTab.categories.${category}`) }}</h3>
      <ul class="icons-tab__list">
        <IconRow
          v-for="{ item: icon, highlights } in matches"
          :key="icon.key"
          :icon-key="icon.key"
          :image="icons.imageOf(icon.key)"
          :highlights="highlights"
          :tags="icon.tags"
          :uses="icons.usesOf(icon.key)"
          :expanded="isExpanded(icon.key)"
          :data-highlight-key="icon.key"
          @update:expanded="setExpanded(icon.key, $event)"
        />
      </ul>
    </section>
    <section v-if="!searching || customMatches.length > 0" class="icons-tab__group">
      <h3 class="icons-tab__title">{{ t("iconsTab.custom") }}</h3>
      <p v-if="sheetStore.icons.length === 0" class="icons-tab__hint">{{ t("iconsTab.customHint") }}</p>
      <ol v-if="customMatches.length > 0" class="icons-tab__list">
        <IconRow
          v-for="({ item: icon, highlights }, index) in customMatches"
          :key="icon.key"
          :icon-key="icon.key"
          :image="icons.imageOf(icon.key)"
          :highlights="highlights"
          :uses="icons.usesOf(icon.key)"
          :problem="icons.isMissing(icon.key) ? t('iconsTab.missingFile') : undefined"
          :open-label="t('iconsTab.edit', { key: icon.key })"
          :expanded="isExpanded(icon.key)"
          :data-highlight-key="icon.key"
          data-reorder-item
          @update:expanded="setExpanded(icon.key, $event)"
          @open="icons.edit(icon.key)"
        >
          <template v-if="!searching" #actions>
            <ReorderHandle :index="index" :count="sheetStore.icons.length" :label="icon.key" @move="icons.move(icon.key, $event)" />
          </template>
        </IconRow>
      </ol>
      <AppButton class="icons-tab__add" :icon="IconPlus" @click="icons.pickNew()">{{ t("iconsTab.add") }}</AppButton>
    </section>
    <UnknownResourceGroup
      :title="t('iconsTab.unknown')"
      :matches="unknownMatches"
      :open-label="(key) => t('iconsTab.addUnknown', { key })"
      @open="icons.pickNew($event)"
      @rename="renames.start('icons', $event)"
    />
    <I18nT keypath="iconsTab.attribution" tag="p" scope="global" class="icons-tab__attribution">
      <template #gameIcons>
        <a href="https://game-icons.net" target="_blank" rel="noopener noreferrer">game-icons.net</a>
      </template>
      <template #gameIconsLicense>
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>
      </template>
      <template #lucide>
        <a href="https://lucide.dev" target="_blank" rel="noopener noreferrer">Lucide</a>
      </template>
      <template #lucideLicense>
        <a href="https://lucide.dev/license" target="_blank" rel="noopener noreferrer">ISC</a>
      </template>
    </I18nT>
    <EditIconDialog />
  </div>
</template>

<style lang="scss" scoped>
// The built-in icons under their category headings (read-only), then the sheet's own icons in their own order with
// "Add icon", the unknown icons and the credits. While a search term is set, the best matches of each group come first
// and the icons cannot be reordered. SVG files dropped anywhere on the tab are added.
.icons-tab {
  @include flex(column, flex-start, stretch, var(--space-lg));
  border-radius: var(--radius-md);

  &--dropping {
    outline: 2px dashed var(--color-primary);
    outline-offset: calc(-1 * var(--space-2xs));
    background: color-mix(in srgb, var(--color-primary) 6%, transparent);
  }
}

.icons-tab__empty,
.icons-tab__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.icons-tab__group {
  @include flex(column, flex-start, stretch, var(--space-xs));
}

.icons-tab__title {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
}

.icons-tab__list {
  @include flex(column, flex-start, stretch);
}

.icons-tab__add {
  align-self: flex-start;
}

.icons-tab__attribution {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);

  a {
    color: inherit;
    text-decoration: underline;

    &:focus-visible {
      @include focus-ring;
    }
  }
}
</style>
