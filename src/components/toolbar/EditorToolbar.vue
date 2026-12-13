<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import AddElementMenu from "@/components/toolbar/AddElementMenu.vue";
import FileMenu from "@/components/toolbar/FileMenu.vue";
import SaveLocation from "@/components/toolbar/SaveLocation.vue";
import SaveStatus from "@/components/toolbar/SaveStatus.vue";
import ZoomControl from "@/components/toolbar/ZoomControl.vue";
import IconButton from "@/components/ui/IconButton.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import PopoverMenu from "@/components/ui/PopoverMenu.vue";
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useDraft } from "@/composables/use-draft";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore, type EditorMode } from "@/stores/editor-store";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconEye from "~icons/lucide/eye";
import IconEyeOff from "~icons/lucide/eye-off";
import IconLibraryBig from "~icons/lucide/library-big";
import IconMenu from "~icons/lucide/menu";
import IconPencilRuler from "~icons/lucide/pencil-ruler";
import IconRedo from "~icons/lucide/redo-2";
import IconSettings from "~icons/lucide/settings";
import IconUndo from "~icons/lucide/undo-2";
import IconUserPen from "~icons/lucide/user-pen";

const { t } = useI18n();
const editor = useEditorStore();
const dialogs = useDialogStore();
const design = useDesignStore();
const sheetStore = useSheetStore();
const history = useHistoryStore();

const { value: sheetName, apply: applySheetName } = useDraft(() => sheetStore.sheet.name, editor.renameSheet);

const mode = computed({
  get: () => editor.mode,
  set: (next: EditorMode) => editor.setMode(next),
});

const sheetActions = computed(
  () =>
    [
      { dialog: "resources", icon: IconLibraryBig, label: t("toolbar.resources") },
      { dialog: "settings", icon: IconSettings, label: t("toolbar.settings") },
    ] as const,
);

const modeOptions = computed<ChoiceOption<EditorMode>[]>(() => [
  { value: "design", label: t("toolbar.design"), icon: IconPencilRuler },
  { value: "fill", label: t("toolbar.fill"), icon: IconUserPen },
]);
</script>

<template>
  <header class="editor-toolbar">
    <div class="editor-toolbar__file">
      <input
        class="editor-toolbar__name"
        type="text"
        v-model="sheetName"
        :placeholder="t('toolbar.untitled')"
        :aria-label="t('toolbar.sheetName')"
        data-highlight-key="sheetName"
        @change="applySheetName"
      />
      <SaveLocation />
      <SaveStatus />
      <FileMenu />
    </div>
    <SegmentedControl v-model="mode" class="editor-toolbar__mode" :label="t('toolbar.mode')" :options="modeOptions" labels-from="xs" />
    <div class="editor-toolbar__end">
      <div class="editor-toolbar__commands">
        <IconButton :icon="IconUndo" :label="t('toolbar.undo')" :disabled="!history.canUndo" @click="history.undo" />
        <IconButton :icon="IconRedo" :label="t('toolbar.redo')" :disabled="!history.canRedo" @click="history.redo" />
        <AddElementMenu v-if="editor.mode === 'design'" />
        <span class="editor-toolbar__sheet-buttons">
          <IconButton
            v-if="editor.mode === 'design'"
            :icon="design.showHidden ? IconEye : IconEyeOff"
            :label="t('toolbar.showHidden')"
            :pressed="design.showHidden"
            @click="design.setShowHidden(!design.showHidden)"
          />
          <IconButton
            v-for="action in sheetActions"
            :key="action.dialog"
            :icon="action.icon"
            :label="action.label"
            @click="dialogs.open({ kind: action.dialog })"
          />
        </span>
        <span class="editor-toolbar__sheet-menu">
          <PopoverMenu align="end">
            <template #trigger="{ trigger }">
              <IconButton v-bind="trigger" :icon="IconMenu" :label="t('toolbar.more')" />
            </template>
            <MenuItem v-if="editor.mode === 'design'" :icon="IconEye" :checked="design.showHidden" @select="design.setShowHidden(!design.showHidden)">
              {{ t("toolbar.showHidden") }}
            </MenuItem>
            <MenuItem v-for="action in sheetActions" :key="action.dialog" :icon="action.icon" @select="dialogs.open({ kind: action.dialog })">
              {{ action.label }}
            </MenuItem>
          </PopoverMenu>
        </span>
      </div>
      <ZoomControl class="editor-toolbar__zoom" />
    </div>
  </header>
</template>

<style lang="scss" scoped>
// Anchor for the bottom sheets of AppDialog: they never extend above the toolbar.
//
// Narrow screens use two rows: the name and the zoom on top, the mode switch and the commands below. The name spans
// into the commands' column and the mode switch gets all room the commands leave (it shows only its icons when that
// is too little).
.editor-toolbar {
  anchor-name: --app-header;
  display: grid;
  grid-template-areas:
    "name name zoom"
    "mode commands commands";
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: var(--space-xs);
  padding: var(--space-xs);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);

  @include respond-to(xxs) {
    gap: var(--space-xs) var(--space-sm);
    padding-inline: var(--space-sm);
  }

  // One row on wide screens: both side columns share the remaining width equally, so the mode switch sits in the
  // middle of the screen.
  @include respond-to(md) {
    grid-template-areas: "name mode end";
    grid-template-columns: 1fr auto 1fr;
    padding-inline: var(--space-md);
  }
}

// The sheet name with its save location, save status and the file menu.
.editor-toolbar__file {
  @include flex(row, flex-start, center, var(--space-2xs));
  grid-area: name;
  min-width: 0;
}

.editor-toolbar__name {
  @include truncate;
  min-width: 0;
  max-width: 20rem;
  min-height: var(--control-height-sm);
  padding: 0 var(--space-xs);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: transparent;
  font-weight: var(--font-weight-semibold);
  field-sizing: content;

  &::placeholder {
    color: var(--color-text-muted);
    font-weight: var(--font-weight-regular);
  }

  &:hover {
    border-color: var(--color-border);
  }
}

.editor-toolbar__mode {
  grid-area: mode;
  justify-self: start;

  @include respond-to(md) {
    justify-self: center;
  }
}

// Narrow screens place the commands and the zoom in separate grid cells; wide screens group them at the end of the
// row.
.editor-toolbar__end {
  display: contents;

  @include respond-to(md) {
    @include flex(row, flex-end, center, var(--space-sm));
    grid-area: end;
  }
}

.editor-toolbar__commands {
  @include flex(row, flex-end, center, var(--space-2xs));
  grid-area: commands;
}

// On very narrow screens (down to 280 px) the resources and the sheet settings share a menu and the toolbar uses
// tighter spacing, so the commands still fit next to the mode switch.
.editor-toolbar__sheet-buttons {
  display: none;

  @include respond-to(xxs) {
    display: contents;
  }
}

.editor-toolbar__sheet-menu {
  display: contents;

  @include respond-to(xxs) {
    display: none;
  }
}

.editor-toolbar__zoom {
  grid-area: zoom;
  justify-self: end;
}
</style>
