<script lang="ts" setup>
import RenderedText from "@/components/sheet/RenderedText.vue";
import type { ElementOfType } from "@/model/elements";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";

defineProps<{
  element: ElementOfType<"text">;
}>();

const editor = useEditorStore();
const script = useScriptStore();
</script>

<template>
  <div class="text-element" data-scroll-container>
    <RenderedText :parts="script.contentOf(element.id)" :source="element.content" :design="editor.mode === 'design'" blocks />
  </div>
</template>

<style lang="scss" scoped>
.text-element {
  height: 100%;
  overflow: auto;
  white-space: pre-wrap;
}
</style>
