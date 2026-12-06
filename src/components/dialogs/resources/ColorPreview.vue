<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ColorSwatch from "@/components/ui/ColorSwatch.vue";
import { colorValueSchema, darkColor } from "@/model/sheet-colors";

const props = defineProps<{
  content: unknown;
  title: string;
}>();

const { t } = useI18n();

const color = computed(() => colorValueSchema.safeParse(props.content).data);
</script>

<template>
  <span v-if="color" class="color-preview" :title="title">
    <ColorSwatch :color="color.light" :label="t('colorsTab.lightOf', { title })" />
    <ColorSwatch :color="darkColor(color)" :label="t(color.dark === undefined ? 'colorsTab.darkAutomaticOf' : 'colorsTab.darkOf', { title })" />
  </span>
</template>

<style lang="scss" scoped>
// The light and the dark value of a color side by side. The swatches take their size from the font size.
.color-preview {
  @include flex(row, flex-start, center, var(--space-2xs));
}
</style>
