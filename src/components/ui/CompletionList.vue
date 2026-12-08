<script lang="ts" setup>
import type { Component } from "vue";

import ColorSwatch from "@/components/ui/ColorSwatch.vue";
import type { FloatingAnchor } from "@/components/ui/floating-position";
import FloatingListbox from "@/components/ui/FloatingListbox.vue";
import MaskedIcon from "@/components/ui/MaskedIcon.vue";
import type { CompletionPreview } from "@/script/completion";

export interface CompletionListItem {
  id: string;
  label: string;
  detail?: string;
  description?: string;
  icon?: Component;
  preview?: CompletionPreview;
}

defineProps<{
  id: string;
  items: readonly CompletionListItem[];
  activeIndex: number;
  anchor: FloatingAnchor | undefined;
  label: string;
}>();

const emit = defineEmits<{
  select: [index: number];
}>();
</script>

<template>
  <FloatingListbox :id="id" class="completion-list" :items="items" :active-index="activeIndex" :anchor="anchor" :label="label" @select="emit('select', $event)">
    <template #item="{ item }">
      <ColorSwatch v-if="item.preview?.kind === 'color'" class="completion-list__icon" :color="item.preview.color" />
      <MaskedIcon v-else-if="item.preview?.kind === 'icon'" class="completion-list__icon completion-list__icon--preview" :image="item.preview.image" />
      <img v-else-if="item.preview?.kind === 'image'" class="completion-list__icon completion-list__icon--image" :src="item.preview.url" alt="" />
      <component :is="item.icon" v-else-if="item.icon" class="completion-list__icon" aria-hidden="true" />
      <span class="completion-list__label">{{ item.label }}</span>
      <span v-if="item.detail" class="completion-list__detail">{{ item.detail }}</span>
      <span v-if="item.description" class="completion-list__description">{{ item.description }}</span>
    </template>
  </FloatingListbox>
</template>

<style lang="scss" scoped>
// Placed next to the caret when it opens and while typing.
.completion-list {
  min-width: 14rem;
  max-height: 16rem;
}

.completion-list__icon {
  @include icon-size(var(--icon-size-sm));
  color: var(--color-primary);

  // An icon resource shows itself in the text color, as on the sheet.
  &--preview {
    color: var(--color-text);
  }

  // An image resource shows a thumbnail of itself.
  &--image {
    object-fit: contain;
  }
}

.completion-list__label {
  font-family: var(--font-family-mono);
}

.completion-list__detail {
  @include truncate;
  min-width: 0;
  color: var(--color-text-muted);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-xs);
}

.completion-list__description {
  flex-shrink: 0;
  margin-inline-start: auto;
  padding-inline-start: var(--space-sm);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
