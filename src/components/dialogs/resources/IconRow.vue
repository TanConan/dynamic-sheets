<script lang="ts" setup>
import ResourceRow from "@/components/dialogs/resources/ResourceRow.vue";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import MaskedIcon from "@/components/ui/MaskedIcon.vue";
import type { Span } from "@/script";
import type { Use } from "@/stores/script-store";

defineProps<{
  iconKey: string;
  image: string | undefined;
  highlights: readonly Span[];
  uses: readonly Use[];
  tags?: readonly string[];
  problem?: string;
  openLabel?: string;
}>();

const expanded = defineModel<boolean>("expanded", { required: true });

const emit = defineEmits<{
  open: [];
}>();

defineSlots<{
  actions?(): unknown;
}>();
</script>

<template>
  <ResourceRow v-model:expanded="expanded" :name="iconKey" :uses="uses" :open-label="openLabel" @open="emit('open')">
    <MaskedIcon class="icon-row__preview" :image="image" :label="iconKey" />
    <span class="icon-row__name">
      <HighlightedText class="icon-row__key" :title="iconKey" :text="iconKey" :highlights="highlights" />
      <span v-if="problem" class="icon-row__problem">{{ problem }}</span>
      <span v-else-if="tags?.length" class="icon-row__tags">{{ tags.join(", ") }}</span>
    </span>
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </ResourceRow>
</template>

<style lang="scss" scoped>
// One icon: its silhouette in the text color, its key and the search tags of a built-in icon. A custom icon opens with a
// press anywhere on the row; a built-in one is read-only.
.icon-row__preview {
  font-size: var(--font-size-lg);
}

.icon-row__name {
  @include flex(row, flex-start, baseline, var(--space-sm));
  flex: 1;
  min-width: 0;
}

.icon-row__key {
  @include truncate;
  flex-shrink: 0;
  max-width: 100%;
  font-family: var(--font-family-mono);
}

.icon-row__problem {
  @include truncate;
  min-width: 0;
  color: var(--color-danger);
  font-size: var(--font-size-xs);
}

.icon-row__tags {
  @include truncate;
  min-width: 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
