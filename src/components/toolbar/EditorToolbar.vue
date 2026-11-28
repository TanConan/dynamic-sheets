<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import AddElementMenu from "@/components/toolbar/AddElementMenu.vue";
import ZoomControl from "@/components/toolbar/ZoomControl.vue";
import IconButton from "@/components/ui/IconButton.vue";
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore, type EditorMode } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconFileCog from "~icons/lucide/file-cog";
import IconPencilRuler from "~icons/lucide/pencil-ruler";
import IconUserPen from "~icons/lucide/user-pen";
import IconVariable from "~icons/lucide/variable";

const { t } = useI18n();
const editor = useEditorStore();
const dialogs = useDialogStore();
const sheetStore = useSheetStore();

const mode = computed({
  get: () => editor.mode,
  set: (next: EditorMode) => editor.setMode(next),
});

const modeOptions = computed<ChoiceOption<EditorMode>[]>(() => [
  { value: "design", label: t("toolbar.design"), icon: IconPencilRuler },
  { value: "fill", label: t("toolbar.fill"), icon: IconUserPen },
]);
</script>

<template>
  <header class="editor-toolbar">
    <input
      class="editor-toolbar__name"
      type="text"
      :value="sheetStore.sheet.name"
      :placeholder="t('toolbar.untitled')"
      :aria-label="t('toolbar.sheetName')"
      @input="sheetStore.rename(($event.target as HTMLInputElement).value)"
    />
    <SegmentedControl v-model="mode" class="editor-toolbar__mode" :label="t('toolbar.mode')" :options="modeOptions" />
    <div class="editor-toolbar__end">
      <div class="editor-toolbar__actions">
        <AddElementMenu v-if="editor.mode === 'design'" />
        <IconButton :icon="IconVariable" :label="t('toolbar.variables')" @click="dialogs.open({ kind: 'variables' })" />
        <IconButton :icon="IconFileCog" :label="t('toolbar.sheetSettings')" @click="dialogs.open({ kind: 'sheet-settings' })" />
      </div>
      <ZoomControl class="editor-toolbar__zoom" />
    </div>
  </header>
</template>

<style lang="scss" scoped>
// Anchor for the bottom sheets of AppDialog: they never extend above the toolbar.
.editor-toolbar {
  anchor-name: --app-header;
  display: grid;
  grid-template-areas:
    "name zoom"
    "mode actions";
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-xs) var(--space-sm);
  padding: var(--space-xs) var(--space-sm);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);

  // One row on wide screens: both side columns share the remaining width equally, so the mode switch sits in the
  // middle of the screen.
  @include respond-to(md) {
    grid-template-areas: "name mode end";
    grid-template-columns: 1fr auto 1fr;
    padding-inline: var(--space-md);
  }
}

.editor-toolbar__name {
  @include truncate;
  grid-area: name;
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

// Narrow screens place actions and zoom in separate grid cells; wide screens group them at the end of the row.
.editor-toolbar__end {
  display: contents;

  @include respond-to(md) {
    @include flex(row, flex-end, center, var(--space-sm));
    grid-area: end;
  }
}

.editor-toolbar__actions {
  @include flex(row, flex-end, center, var(--space-2xs));
  grid-area: actions;
}

.editor-toolbar__zoom {
  grid-area: zoom;
  justify-self: end;
}
</style>
