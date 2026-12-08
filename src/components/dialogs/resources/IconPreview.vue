<script lang="ts" setup>
import { computed } from "vue";

import MaskedIcon from "@/components/ui/MaskedIcon.vue";
import { iconContentSchema, maskImageOfUrl } from "@/model/sheet-icons";
import { useFileStore } from "@/stores/file-store";

const props = defineProps<{
  content: unknown;
  title: string;
}>();

const files = useFileStore();

const image = computed(() => {
  const icon = iconContentSchema.safeParse(props.content).data;
  const url = icon === undefined ? undefined : files.urlOf(icon.file);
  return url === undefined ? undefined : maskImageOfUrl(url);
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
