<script lang="ts" setup>
import { provideControlActions, useControlActions } from "@/components/sheet/control-actions";
import RenderedText from "@/components/sheet/RenderedText.vue";
import type { RenderedPart } from "@/script";
import { useEditorStore } from "@/stores/editor-store";
import type { TableCellPlace } from "@/stores/sheet-store";

const props = defineProps<{
  place: TableCellPlace;
  parts: readonly RenderedPart[];
  source: string;
  design?: boolean;
}>();

const editor = useEditorStore();
const field = useControlActions();

if (field !== undefined) {
  provideControlActions({
    change: (span, value) => editor.replaceInTableCell(props.place, span, value),
    preview: (span, value) => editor.previewInTableCell(props.place, span, value),
    cancel: () => editor.discardPreview(),
    disabled: () => field.disabled(),
  });
}
</script>

<template>
  <RenderedText :parts="parts" :source="source" :design="design" blocks />
</template>
