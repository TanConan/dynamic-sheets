<script lang="ts" setup>
import { useId } from "vue";
import { useI18n } from "vue-i18n";

import UsesToggle from "@/components/dialogs/resources/UsesToggle.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { useExpandedKeys } from "@/composables/use-expanded-keys";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { Span } from "@/script";
import type { UnknownResourceEntry } from "@/stores/script-store";
import IconPencil from "~icons/lucide/pencil";

defineProps<{
  title: string;
  matches: readonly { item: UnknownResourceEntry; highlights: readonly Span[] }[];
  openLabel: (key: string) => string;
}>();

const emit = defineEmits<{
  open: [key: string];
  rename: [key: string];
}>();

const { t } = useI18n();
const errorMessage = useScriptErrorMessage();
const { isExpanded, setExpanded } = useExpandedKeys();
const id = useId();

function usesId(key: string) {
  return `${id}-${key}`;
}
</script>

<template>
  <section v-if="matches.length > 0" class="unknown-resource-group">
    <h3 class="unknown-resource-group__title">{{ title }}</h3>
    <ul class="unknown-resource-group__list">
      <li v-for="{ item, highlights } in matches" :key="item.key" class="unknown-resource-group__item" :data-resource-key="item.key">
        <span class="unknown-resource-group__row">
          <span class="unknown-resource-group__name">
            <HighlightedText class="unknown-resource-group__key" :title="item.key" :text="item.key" :highlights="highlights" />
            <span class="unknown-resource-group__error">{{ errorMessage(item.error) }}</span>
          </span>
          <IconButton
            class="unknown-resource-group__rename"
            :icon="IconPencil"
            :label="t('resourcesDialog.renameReferences', { name: item.key })"
            size="sm"
            @click="emit('rename', item.key)"
          />
          <UsesToggle
            :name="item.key"
            :count="item.uses.length"
            :controls="usesId(item.key)"
            :expanded="isExpanded(item.key)"
            @update:expanded="setExpanded(item.key, $event)"
          />
          <button type="button" class="unknown-resource-group__open" :aria-label="openLabel(item.key)" @click="emit('open', item.key)" />
        </span>
        <UsesTree v-if="isExpanded(item.key)" :id="usesId(item.key)" class="unknown-resource-group__uses" :uses="item.uses" />
      </li>
    </ul>
  </section>
</template>

<style lang="scss" scoped>
// Referenced keys that match no resource, below the resources of the tab: each with its error and uses. A press on the
// row runs its main action (`open`); renaming and the uses toggle sit above that button.
.unknown-resource-group {
  @include flex(column, flex-start, stretch, var(--space-xs));
}

.unknown-resource-group__title {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
}

.unknown-resource-group__list {
  @include flex(column, flex-start, stretch);
}

.unknown-resource-group__item {
  border-bottom: 1px solid var(--color-border);
}

.unknown-resource-group__row {
  @include flex(row, flex-start, center, var(--space-sm));
  position: relative;
  min-height: var(--control-height);
  padding: var(--space-2xs) var(--space-xs);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-sm);

  &:hover {
    background: var(--color-surface-hover);
  }
}

.unknown-resource-group__name {
  @include flex(row, flex-start, baseline, var(--space-sm));
  flex: 1;
  flex-wrap: wrap;
  min-width: 0;
}

.unknown-resource-group__key {
  @include truncate;
  font-family: var(--font-family-mono);
}

.unknown-resource-group__error {
  color: var(--color-danger);
  font-size: var(--font-size-xs);
}

.unknown-resource-group__rename {
  position: relative;
  z-index: 1;
}

.unknown-resource-group__open {
  @include stretched-button;
}

.unknown-resource-group__uses {
  contain: inline-size;
  padding: var(--space-xs);
  background: var(--color-background);
}
</style>
