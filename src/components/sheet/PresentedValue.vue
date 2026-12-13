<script lang="ts" setup>
import { computed } from "vue";

import InlineControl from "@/components/sheet/InlineControl.vue";
import RenderedValue from "@/components/sheet/RenderedValue.vue";
import { styleProperties } from "@/components/sheet/sheet-style";
import SheetTag from "@/components/sheet/SheetTag.vue";
import type { InlineControl as Control, Span, StringPart, Value, ValueStyle } from "@/script";
import type { ImageSize } from "@/script/image-size";

const props = defineProps<{
  content: readonly StringPart[];
  styleValue?: ValueStyle;
  control?: Control;
  tag?: boolean;
  tooltip?: readonly StringPart[];
  imageSize?: ImageSize;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  controlChange: [span: Span, value: Value];
  controlPreview: [span: Span, value: Value];
  controlCancel: [];
}>();

const style = computed(() => (props.styleValue === undefined ? undefined : styleProperties(props.styleValue)));
</script>

<template>
  <span
    class="presented-value"
    :class="{
      'presented-value--sized': styleValue?.fontSize !== undefined,
      'presented-value--marked': control === undefined && !tag,
    }"
    :style="style"
  >
    <InlineControl
      v-if="control"
      :control="control"
      :disabled="disabled"
      @change="(span, value) => emit('controlChange', span, value)"
      @preview="(span, value) => emit('controlPreview', span, value)"
      @cancel="emit('controlCancel')"
    />
    <SheetTag v-else-if="tag" :tooltip="tooltip"><RenderedValue :parts="content" /></SheetTag>
    <RenderedValue v-else :parts="content" :image-size="imageSize" />
  </span>
</template>

<style lang="scss" scoped>
// A value with its own font size gets the line height of the sheet for that size (see SheetElement): its line grows to
// the next half grid line instead of overlapping the lines around it.
.presented-value--sized {
  line-height: round(up, 1.25em, calc(var(--cell-size) / 2));
}

.presented-value--marked {
  @include sheet-marker;
}
</style>
