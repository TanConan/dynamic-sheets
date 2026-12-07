<script lang="ts" setup>
import { computed } from "vue";

import MaskedIcon from "@/components/ui/MaskedIcon.vue";
import { iconContentSchema, iconMaskImage } from "@/model/sheet-icons";

const props = defineProps<{
  content: unknown;
  title: string;
}>();

const image = computed(() => {
  const icon = iconContentSchema.safeParse(props.content).data;
  return icon === undefined ? undefined : iconMaskImage(icon.svg);
});
</script>

<template>
  <MaskedIcon v-if="image" class="icon-preview" :image="image" :label="title" />
</template>

<style lang="scss" scoped>
// The silhouette of an icon's content, as large as a color preview.
.icon-preview {
  font-size: var(--font-size-lg);
}
</style>
