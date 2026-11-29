<script lang="ts" setup>
import DiscardChangesDialog from "@/components/dialogs/DiscardChangesDialog.vue";
import ElementDialog from "@/components/dialogs/ElementDialog.vue";
import SheetSettingsDialog from "@/components/dialogs/SheetSettingsDialog.vue";
import VariablesDialog from "@/components/dialogs/VariablesDialog.vue";
import SheetView from "@/components/sheet/SheetView.vue";
import EditorToolbar from "@/components/toolbar/EditorToolbar.vue";
import { useHistoryShortcuts } from "@/composables/use-history-shortcuts";
import { useReleaseFocusOnEmptyTap } from "@/composables/use-release-focus-on-empty-tap";
import { createDemoSheet } from "@/model/demo-sheet";
import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

useReleaseFocusOnEmptyTap();
useHistoryShortcuts();

if (import.meta.env.DEV && new URLSearchParams(location.search).has("demo")) {
  useSheetStore().load(createDemoSheet());
  useEditorStore().setMode("fill");
}
</script>

<template>
  <div class="app">
    <EditorToolbar />
    <SheetView />
    <ElementDialog />
    <SheetSettingsDialog />
    <VariablesDialog />
    <DiscardChangesDialog />
  </div>
</template>

<style lang="scss" scoped>
.app {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  height: 100dvh;
}
</style>
