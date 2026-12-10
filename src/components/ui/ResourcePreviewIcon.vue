<script lang="ts" setup>
import ColorSwatch from "@/components/ui/ColorSwatch.vue";
import MaskedIcon from "@/components/ui/MaskedIcon.vue";
import type { CompletionPreview } from "@/script/completion";

defineProps<{
  preview: CompletionPreview;
}>();
</script>

<template>
  <ColorSwatch v-if="preview.kind === 'color'" class="resource-preview-icon" :color="preview.color" />
  <MaskedIcon v-else-if="preview.kind === 'icon'" class="resource-preview-icon resource-preview-icon--icon" :image="preview.image" />
  <img v-else class="resource-preview-icon resource-preview-icon--image" :src="preview.url" alt="" />
</template>

<style lang="scss" scoped>
// A small preview of a resource next to its key: the swatch of a color, an icon in the text color (as on the sheet), or
// a thumbnail of an image.
.resource-preview-icon {
  @include icon-size(var(--icon-size-sm));

  &--icon {
    color: var(--color-text);
  }

  &--image {
    object-fit: contain;
  }
}
</style>
