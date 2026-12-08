<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ImagePreview from "@/components/dialogs/resources/ImagePreview.vue";
import ResourceRow from "@/components/dialogs/resources/ResourceRow.vue";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import { imageHost, type SheetImage } from "@/model/sheet-images";
import type { Span } from "@/script";
import { useImageStore } from "@/stores/image-store";
import type { Use } from "@/stores/script-store";

const props = defineProps<{
  image: SheetImage;
  highlights: readonly Span[];
  uses: readonly Use[];
}>();

const expanded = defineModel<boolean>("expanded", { required: true });

const emit = defineEmits<{
  open: [];
}>();

defineSlots<{
  actions?(): unknown;
}>();

const { t } = useI18n();
const images = useImageStore();

const display = computed(() => images.displayOf(props.image.key));

const problem = computed(() => {
  switch (display.value?.status) {
    case "missing":
      return t("imagesTab.missingFile");
    case "broken":
      return t("imagesTab.brokenLink");
    default:
      return undefined;
  }
});

const details = computed(() => {
  const { source } = props.image;
  return source.kind === "link" ? imageHost(source.url) : images.detailsOf(source);
});
</script>

<template>
  <ResourceRow v-model:expanded="expanded" :name="image.key" :uses="uses" :open-label="t('imagesTab.edit', { key: image.key })" @open="emit('open')">
    <ImagePreview :content="image" :title="images.descriptionOf(image.key)" />
    <span class="image-row__name">
      <HighlightedText class="image-row__key" :title="image.key" :text="image.key" :highlights="highlights" />
      <span v-if="problem" class="image-row__problem">{{ problem }}</span>
      <span v-else class="image-row__details">{{ image.description || details }}</span>
    </span>
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </ResourceRow>
</template>

<style lang="scss" scoped>
// One image: its thumbnail, its key and its description – or, without one, its size (a file) or host (a link). A
// missing file or a link that does not load is shown in its place. A press anywhere on the row opens it.
.image-row__name {
  @include flex(row, flex-start, baseline, var(--space-sm));
  flex: 1;
  min-width: 0;
}

.image-row__key {
  @include truncate;
  flex-shrink: 0;
  max-width: 100%;
  font-family: var(--font-family-mono);
}

.image-row__problem {
  @include truncate;
  min-width: 0;
  color: var(--color-danger);
  font-size: var(--font-size-xs);
}

.image-row__details {
  @include truncate;
  min-width: 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
