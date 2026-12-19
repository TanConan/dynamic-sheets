<script lang="ts" setup>
import { computed, useId } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import ColorField from "@/components/ui/ColorField.vue";
import ColorSwatch from "@/components/ui/ColorSwatch.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import { useKeyProblemMessage } from "@/composables/use-key-problem-message";
import { useOpenModel } from "@/composables/use-open-model";
import { cssColorToHex } from "@/model/color";
import { automaticDark, darkColor } from "@/model/sheet-colors";
import { useColorStore } from "@/stores/color-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconRotateCcw from "~icons/lucide/rotate-ccw";
import IconTrash from "~icons/lucide/trash";

const { t } = useI18n();
const keyProblemMessage = useKeyProblemMessage();
const colors = useColorStore();
const sheetStore = useSheetStore();
const formId = useId();

const open = useOpenModel(
  () => colors.isEditing,
  () => colors.cancel(),
);

const automatic = computed({
  get: () => colors.dark === undefined,
  set: (value: boolean) => {
    colors.dark = value ? undefined : (cssColorToHex(automaticDark(colors.light)) ?? colors.light);
  },
});

const darkOverride = computed({
  get: () => colors.dark ?? colors.light,
  set: (value: string) => (colors.dark = value),
});

const draft = computed(() => ({ light: colors.light, dark: colors.dark }));

function themeValue(key: "paper" | "ink") {
  return colors.editedKey === key ? draft.value : (sheetStore.findColor(key) ?? draft.value);
}

const paperStyle = computed(() => {
  const paper = themeValue("paper");
  const ink = themeValue("ink");
  return {
    "--edit-color-paper-light": paper.light,
    "--edit-color-paper-dark": darkColor(paper),
    "--edit-color-ink-light": ink.light,
    "--edit-color-ink-dark": darkColor(ink),
  };
});

const confirmingRemoval = useOpenModel(
  () => colors.confirmingRemoval,
  () => colors.cancelRemove(),
);

const error = computed(() => keyProblemMessage(colors.keyProblem, "color", colors.key));
</script>

<template>
  <AppDialog v-model:open="open" :title="colors.isAdding ? t('editColorDialog.addTitle') : t('editColorDialog.title')" size="sm">
    <form :id="formId" class="edit-color" @submit.prevent="colors.save">
      <p v-if="colors.isTheme" class="edit-color__theme">
        <code class="edit-color__key">{{ colors.key }}</code>
        <span>{{ t("editColorDialog.themeHint") }}</span>
      </p>
      <TextField v-else autofocus v-model="colors.key" :label="t('editColorDialog.key')" :error="error" code />
      <ColorField v-model="colors.light" :label="t('editColorDialog.light')" />
      <CheckboxField v-model="automatic" :label="t('editColorDialog.automaticDark')" :hint="t('editColorDialog.automaticDarkHint')" variant="switch" />
      <ColorField v-if="!automatic" v-model="darkOverride" :label="t('editColorDialog.dark')" />
      <div class="edit-color__preview" :style="paperStyle">
        <span class="edit-color__paper edit-color__paper--light">
          <ColorSwatch class="edit-color__swatch" :color="colors.light" />
          {{ t("colorsTab.light") }}
        </span>
        <span class="edit-color__paper edit-color__paper--dark">
          <ColorSwatch class="edit-color__swatch" :color="darkColor(draft)" />
          {{ t("colorsTab.dark") }}
        </span>
      </div>
    </form>
    <template #footer>
      <AppButton v-if="colors.isTheme" class="edit-color__remove" :icon="IconRotateCcw" :disabled="colors.isDefault" @click="colors.resetToDefault">
        {{ t("common.resetToDefault") }}
      </AppButton>
      <AppButton v-else-if="!colors.isAdding" class="edit-color__remove" variant="danger" :icon="IconTrash" @click="colors.remove">
        {{ t("editColorDialog.remove") }}
      </AppButton>
      <AppButton @click="colors.cancel">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" type="submit" :form="formId" :disabled="!colors.canSave">
        {{ colors.isAdding ? t("editColorDialog.add") : t("editColorDialog.save") }}
      </AppButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmingRemoval"
      :title="t('editColorDialog.removeUsedTitle')"
      :message="t('editColorDialog.removeUsedMessage', { key: colors.editedKey ?? '' }, colors.editedUses.length)"
      :confirm-label="t('editColorDialog.removeAnyway')"
      :cancel-label="t('common.cancel')"
      @confirm="colors.confirmRemove"
    >
      <UsesTree :uses="colors.editedUses" />
    </ConfirmDialog>
  </AppDialog>
</template>

<style lang="scss" scoped>
.edit-color {
  @include flex(column, flex-start, stretch, var(--space-md));
}

.edit-color__theme {
  @include flex(row, flex-start, baseline, var(--space-xs));
  flex-wrap: wrap;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.edit-color__key {
  color: var(--color-text);
  font-family: var(--font-family-mono);
}

// The color on the sheet's paper with its ink, in light and in dark mode.
.edit-color__preview {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-xs);
}

.edit-color__paper {
  @include flex(row, flex-start, center, var(--space-xs));
  padding: var(--space-sm);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);

  &--light {
    background: var(--edit-color-paper-light);
    color: var(--edit-color-ink-light);
  }

  &--dark {
    background: var(--edit-color-paper-dark);
    color: var(--edit-color-ink-dark);
  }
}

.edit-color__swatch {
  font-size: var(--font-size-xl);
}

// Remove (or Reset to default) sits at the start, away from Cancel and Save.
.edit-color__remove {
  margin-inline-end: auto;
}
</style>
