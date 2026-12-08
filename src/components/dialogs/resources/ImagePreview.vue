<script lang="ts" setup>
import { computed } from "vue";

import { imageContentSchema } from "@/model/sheet-images";
import { useImageStore } from "@/stores/image-store";
import IconImage from "~icons/lucide/image";
import IconImageOff from "~icons/lucide/image-off";

const props = defineProps<{
  content: unknown;
  title: string;
}>();

const images = useImageStore();

const source = computed(() => imageContentSchema.shape.source.safeParse((props.content as { source?: unknown } | undefined)?.source).data);
const display = computed(() => (source.value === undefined ? undefined : images.displayOfSource(source.value)));
const url = computed(() => (display.value?.status === "ready" ? display.value.url : undefined));
const isUnavailable = computed(() => display.value?.status === "missing" || display.value?.status === "broken");

function loaded(event: Event) {
  const image = event.target as HTMLImageElement;
  if (url.value !== undefined) {
    images.reportLoad(url.value, true);
  }
  if (source.value !== undefined) {
    images.recordSize(source.value, { width: image.naturalWidth, height: image.naturalHeight });
  }
}

function failed() {
  if (url.value !== undefined) {
    images.reportLoad(url.value, false);
  }
}
</script>

<template>
  <span class="image-preview" :class="{ 'image-preview--unavailable': isUnavailable }">
    <img v-if="url" class="image-preview__image" :src="url" :alt="title" @load="loaded" @error="failed" />
    <IconImageOff v-else-if="isUnavailable" class="image-preview__icon" :aria-label="title" role="img" />
    <IconImage v-else class="image-preview__icon" aria-hidden="true" />
  </span>
</template>

<style lang="scss" scoped>
// An image's thumbnail, as large as a color preview unless its parent sizes it: the whole image on a checkerboard (so
// transparent parts show), or an icon while it loads and when its file or link is not available.
.image-preview {
  display: inline-grid;
  flex-shrink: 0;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  place-items: center;
  width: 2rem;
  aspect-ratio: 1;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: repeating-conic-gradient(var(--color-surface-hover) 0 25%, var(--color-surface) 0 50%) 50% / 12px 12px;
  color: var(--color-text-muted);

  &--unavailable {
    color: var(--color-danger);
  }
}

.image-preview__image {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.image-preview__icon {
  width: min(1.25rem, 60%);
  height: min(1.25rem, 60%);
}
</style>
