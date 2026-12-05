<script lang="ts" setup>
import DiscardChangesDialog from "@/components/dialogs/DiscardChangesDialog.vue";
import ElementDialog from "@/components/dialogs/ElementDialog.vue";
import LeaveSheetDialog from "@/components/dialogs/LeaveSheetDialog.vue";
import OpenSheetDialog from "@/components/dialogs/OpenSheetDialog.vue";
import PasteResourcesDialog from "@/components/dialogs/PasteResourcesDialog.vue";
import ResourcesDialog from "@/components/dialogs/ResourcesDialog.vue";
import SaveTargetDialog from "@/components/dialogs/SaveTargetDialog.vue";
import SheetSettingsDialog from "@/components/dialogs/SheetSettingsDialog.vue";
import ReopenPrompt from "@/components/sheet/ReopenPrompt.vue";
import SheetView from "@/components/sheet/SheetView.vue";
import ToastStack from "@/components/ToastStack.vue";
import EditorToolbar from "@/components/toolbar/EditorToolbar.vue";
import { useFileShortcuts } from "@/composables/use-file-shortcuts";
import { useHistoryShortcuts } from "@/composables/use-history-shortcuts";
import { useReleaseFocusOnEmptyTap } from "@/composables/use-release-focus-on-empty-tap";
import { useUnsavedChangesGuard } from "@/composables/use-unsaved-changes-guard";
import { devSheetFor } from "@/model/dev-sheets";
import { useEditorStore } from "@/stores/editor-store";
import { usePersistenceStore } from "@/stores/persistence-store";
import { useSheetStore } from "@/stores/sheet-store";

const persistence = usePersistenceStore();

useReleaseFocusOnEmptyTap();
useHistoryShortcuts();
useFileShortcuts();
useUnsavedChangesGuard();

const devSheet = import.meta.env.DEV ? devSheetFor(location.search) : undefined;

if (devSheet !== undefined) {
  useSheetStore().load(devSheet);
  useEditorStore().setMode("fill");
  persistence.skipRestore();
} else {
  void persistence.start();
}
</script>

<template>
  <div class="app">
    <EditorToolbar />
    <ReopenPrompt v-if="persistence.reopening" :file="persistence.reopening" />
    <SheetView v-else-if="persistence.ready" />
    <ElementDialog />
    <SheetSettingsDialog />
    <ResourcesDialog />
    <PasteResourcesDialog />
    <DiscardChangesDialog />
    <OpenSheetDialog />
    <SaveTargetDialog />
    <LeaveSheetDialog />
    <ToastStack />
  </div>
</template>

<style lang="scss" scoped>
.app {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  height: 100dvh;
}
</style>
