<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ShapeOutline from "@/components/sheet/ShapeOutline.vue";
import { PX_PER_PT } from "@/components/sheet/shape-geometry";
import { colorVariable, cornerRadiusValue, styleProperties } from "@/components/sheet/sheet-style";
import SheetIcon from "@/components/sheet/SheetIcon.vue";
import { useRenderedColor } from "@/composables/use-rendered-color";
import { styleContentSchema } from "@/model/sheet-styles";
import { isBlockStyle, sampleMarkerOf } from "@/script";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  content: unknown;
  title: string;
}>();

const WIDTH = 40;
const HEIGHT = 26;
const MAX_STROKE = HEIGHT / 4;

const { t } = useI18n();
const script = useScriptStore();
const { colorVariables } = useRenderedColor();

const style = computed(() => {
  const content = styleContentSchema.safeParse(props.content).data;
  const result = content === undefined ? undefined : script.styleOfSource(content.style);
  return result?.ok ? result.value : undefined;
});

const rootStyle = computed(() => {
  const current = style.value ?? {};
  return {
    ...colorVariables.value,
    ...styleProperties({ ...current, fontSize: undefined, textAlign: undefined }),
    width: `${WIDTH}px`,
    height: `${HEIGHT}px`,
    borderRadius: cornerRadiusValue(current.borderRadius ?? 0, current.borderSides),
    ...(current.boxBackground === undefined ? {} : { backgroundColor: colorVariable(current.boxBackground.key) }),
  };
});

const marker = computed(() => (isBlockStyle(style.value) ? sampleMarkerOf(style.value) : undefined));

const outline = computed(() => {
  const current = style.value;
  const width = Math.min((current?.borderWidth ?? 0) * PX_PER_PT, MAX_STROKE);
  return width === 0
    ? undefined
    : {
        width: WIDTH,
        height: HEIGHT,
        strokeWidth: width,
        strokeStyle: current?.borderStyle ?? "solid",
        strokeColor: colorVariable(current?.borderColor?.key ?? "border"),
        radius: (current?.borderRadius ?? 0) * PX_PER_PT,
        ...(current?.borderSides === undefined ? {} : { sides: current.borderSides }),
      };
});
</script>

<template>
  <span v-if="style" class="style-preview" :style="rootStyle" :title="title" role="img" :aria-label="t('stylesTab.previewOf', { title })">
    <span v-if="marker" class="style-preview__marker" aria-hidden="true">
      <template v-if="marker.kind === 'text'">{{ marker.text }}</template>
      <SheetIcon v-else :icon-key="marker.key" />
    </span>
    <span class="style-preview__sample" aria-hidden="true">{{ t("stylesTab.sample") }}</span>
    <ShapeOutline v-if="outline" kind="rectangle" v-bind="outline" />
  </span>
</template>

<style lang="scss" scoped>
// A sample of a named style: "Aa" in its text style inside a small box with its border (on its sides), radius and box
// background, drawn in the rendered sheet colors on the paper. A list style shows its first marker before it.
.style-preview {
  @include flex(row, center, center);
  position: relative;
  flex-shrink: 0;
  background-color: var(--sheet-paper);
  color: var(--sheet-ink);
  font-size: var(--font-size-sm);
  line-height: 1;
}

.style-preview__marker {
  margin-inline-end: 0.25em;
  font-size: 0.85em;
}

.style-preview__sample {
  @include sheet-marker;
}
</style>
