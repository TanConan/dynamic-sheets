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
    <ColorSwatch :color="darkColor(color)" :label="t('colorsTab.darkOf', { title })" />
  </span>
</template>

<style lang="scss" scoped>
.color-preview {
  @include flex(row, flex-start, center, var(--space-2xs));
}
</style>
