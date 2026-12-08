<script lang="ts" setup>
import { computed } from "vue";

import SheetImage from "@/components/sheet/SheetImage.vue";
import type { ElementOfType } from "@/model/elements";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";
import IconImage from "~icons/lucide/image";

const props = defineProps<{
  element: ElementOfType<"image">;
}>();

const editor = useEditorStore();
const script = useScriptStore();

const image = computed(() => script.imageOf(props.element.id));
</script>

<template>
  <SheetImage v-if="image?.ok" class="image-element" layout="box" :image-key="image.value.key" :fit="element.fit" />
  <span v-else-if="editor.mode === 'design'" class="image-element image-element--empty">
    <IconImage class="image-element__icon" />
  </span>
</template>

<style lang="scss" scoped>
.image-element {
  height: 100%;
}

// Without an image the element shows only in design mode: its dashed design outline with an image icon in the middle.
.image-element--empty {
  display: grid;
  place-items: center;
  color: color-mix(in oklch, var(--sheet-ink) 40%, var(--sheet-paper));
}

.image-element__icon {
  width: min(2em, 50%);
  height: min(2em, 50%);
}
</style>
