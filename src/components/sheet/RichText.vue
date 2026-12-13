<script lang="ts" setup>
import RenderedValue from "@/components/sheet/RenderedValue.vue";
import { useRenderedColor } from "@/composables/use-rendered-color";
import type { RichMessage } from "@/i18n/rich-message";

defineProps<{
  text: RichMessage;
}>();

const { colorVariables } = useRenderedColor();
</script>

<template>
  <span class="rich-text" :style="typeof text === 'string' ? undefined : colorVariables">
    <template v-if="typeof text === 'string'">{{ text }}</template>
    <RenderedValue v-else :parts="text" />
  </span>
</template>

<style lang="scss" scoped>
// A message that may contain rendered sheet content (icons, swatches, styled values, tags) inside UI outside the sheet:
// a toast, a dialog title. The content is drawn like on the sheet, in the colors the sheet renders; its icons take the
// color of the surrounding text.
.rich-text {
  overflow-wrap: anywhere;
}
</style>
