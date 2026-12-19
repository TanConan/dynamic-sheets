<script lang="ts" setup>
import ButtonConfirmationDialog from "@/components/dialogs/ButtonConfirmationDialog.vue";
import FileConflictDialog from "@/components/dialogs/FileConflictDialog.vue";
import ElementDialog from "@/components/dialogs/ElementDialog.vue";
import EditGroupDialog from "@/components/dialogs/resources/EditGroupDialog.vue";
import EditImageDialog from "@/components/dialogs/resources/EditImageDialog.vue";
import LeaveSheetDialog from "@/components/dialogs/LeaveSheetDialog.vue";
import OpenSheetDialog from "@/components/dialogs/OpenSheetDialog.vue";
import PasteResourcesDialog from "@/components/dialogs/PasteResourcesDialog.vue";
import ResourcesDialog from "@/components/dialogs/ResourcesDialog.vue";
import SaveTargetDialog from "@/components/dialogs/SaveTargetDialog.vue";
import SettingsDialog from "@/components/dialogs/SettingsDialog.vue";
import ReopenPrompt from "@/components/sheet/ReopenPrompt.vue";
import SheetView from "@/components/sheet/SheetView.vue";
import ToastStack from "@/components/ToastStack.vue";
import EditorToolbar from "@/components/toolbar/EditorToolbar.vue";
import MarkupToolbar from "@/components/ui/MarkupToolbar.vue";
import { provideMarkupToolbarHost } from "@/composables/markup-toolbar-host";
import { useEditorTheme } from "@/composables/use-editor-theme";
import { useFileShortcuts } from "@/composables/use-file-shortcuts";
import { useHistoryShortcuts } from "@/composables/use-history-shortcuts";
import { useReleaseFocusOnEmptyTap } from "@/composables/use-release-focus-on-empty-tap";
import { useUnsavedChangesGuard } from "@/composables/use-unsaved-changes-guard";
import { devSheetFor } from "@/model/dev-sheets";
import { useEditorStore } from "@/stores/editor-store";
import { useGoogleAuthStore } from "@/stores/google-auth-store";
import { usePersistenceStore } from "@/stores/persistence-store";

const persistence = usePersistenceStore();

useEditorTheme();
useReleaseFocusOnEmptyTap();
useHistoryShortcuts();
useFileShortcuts();
useUnsavedChangesGuard();

const markupField = provideMarkupToolbarHost();

useGoogleAuthStore().preload();

const devSheet = import.meta.env.DEV ? devSheetFor(location.search) : undefined;

if (devSheet !== undefined) {
  useEditorStore().setMode("fill");
  void persistence.showDevSheet(devSheet);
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
    <EditImageDialog host="sheet" />
    <EditGroupDialog host="sheet" />
    <SettingsDialog />
    <ResourcesDialog />
    <PasteResourcesDialog />
    <OpenSheetDialog />
    <SaveTargetDialog />
    <LeaveSheetDialog />
    <FileConflictDialog />
    <ButtonConfirmationDialog />
    <ToastStack />
    <MarkupToolbar :field="markupField" />
  </div>
</template>

<style lang="scss" scoped>
.app {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  height: 100dvh;
}
</style>
