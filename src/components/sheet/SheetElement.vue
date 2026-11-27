<script lang="ts" setup>
import { computed } from "vue";

import ElementErrorBadge from "@/components/sheet/ElementErrorBadge.vue";
import CheckboxElement from "@/components/sheet/elements/CheckboxElement.vue";
import LabelElement from "@/components/sheet/elements/LabelElement.vue";
import NumberElement from "@/components/sheet/elements/NumberElement.vue";
import RadioGroupElement from "@/components/sheet/elements/RadioGroupElement.vue";
import SelectElement from "@/components/sheet/elements/SelectElement.vue";
import TextareaElement from "@/components/sheet/elements/TextareaElement.vue";
import TextElement from "@/components/sheet/elements/TextElement.vue";
import type { SheetElement } from "@/model/elements";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  element: SheetElement;
}>();

const editor = useEditorStore();
const script = useScriptStore();

const errors = computed(() => script.errorsOf(props.element.id));

const style = computed(() => {
  const { element } = props;
  return {
    gridArea: `${element.y + 1} / ${element.x + 1} / span ${element.h} / span ${element.w}`,
    zIndex: element.z,
    ...("style" in element
      ? {
          fontSize: `${element.style.fontSize}pt`,
          fontWeight: element.style.fontWeight === "bold" ? "bold" : "normal",
          textAlign: element.style.textAlign,
        }
      : {}),
  };
});
</script>

<template>
  <div class="sheet-element" :class="`sheet-element--${element.type}`" :style="style">
    <div class="sheet-element__content" :inert="editor.mode === 'design'">
      <TextElement v-if="element.type === 'text'" :element="element" />
      <LabelElement v-else-if="element.type === 'label'" :element="element" />
      <TextareaElement v-else-if="element.type === 'textarea'" :element="element" />
      <NumberElement v-else-if="element.type === 'number'" :element="element" />
      <CheckboxElement v-else-if="element.type === 'checkbox'" :element="element" />
      <SelectElement v-else-if="element.type === 'select'" :element="element" />
      <RadioGroupElement v-else-if="element.type === 'radio-group'" :element="element" />
    </div>
    <ElementErrorBadge v-if="errors.length > 0" :errors="errors" />
  </div>
</template>

<style lang="scss" scoped>
.sheet-element {
  position: relative;
  min-width: 0;
  min-height: 0;
  line-height: 1.3;
}

.sheet-element__content {
  height: 100%;
}
</style>
