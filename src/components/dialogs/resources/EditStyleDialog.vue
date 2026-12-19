<script lang="ts" setup>
import { computed, ref, useId } from "vue";
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import StyleFields, { type StyleFieldGroup } from "@/components/dialogs/element/StyleFields.vue";
import StylePreview from "@/components/dialogs/resources/StylePreview.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import TextField from "@/components/ui/TextField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useKeyProblemMessage } from "@/composables/use-key-problem-message";
import { useOpenModel } from "@/composables/use-open-model";
import { useScriptErrorsMessage } from "@/composables/use-script-error-message";
import { ALL_STYLE_PROPERTIES, useStyleStore } from "@/stores/style-store";
import IconRotateCcw from "~icons/lucide/rotate-ccw";
import IconTrash from "~icons/lucide/trash";

type StyleTab = "text" | "box" | "block";

const STYLE_TABS: readonly StyleTab[] = ["text", "box", "block"];
const TAB_GROUPS: Readonly<Record<StyleTab, readonly StyleFieldGroup[]>> = { text: ["named", "text"], box: ["box"], block: ["block"] };

const { t } = useI18n();
const keyProblemMessage = useKeyProblemMessage();
const errorsMessage = useScriptErrorsMessage();
const styles = useStyleStore();
const formId = useId();
const tab = ref<StyleTab>("text");

const tabs = computed<ChoiceOption<StyleTab>[]>(() => STYLE_TABS.map((value) => ({ value, label: t(`editStyleDialog.tabs.${value}`) })));

const open = useOpenModel(
  () => styles.isEditing,
  () => styles.cancel(),
);

const confirmingRemoval = useOpenModel(
  () => styles.confirmingRemoval,
  () => styles.cancelRemove(),
);

const keyError = computed(() => keyProblemMessage(styles.keyProblem, "style", styles.key));
const expressionError = computed(() => errorsMessage(styles.errors));
</script>

<template>
  <AppDialog
    v-model:open="open"
    v-model:tab="tab"
    :title="styles.isAdding ? t('editStyleDialog.addTitle') : t('editStyleDialog.title')"
    :tabs="tabs"
    :tabs-label="t('editStyleDialog.tabList')"
  >
    <template #aboveTabs>
      <div class="edit-style__key">
        <p v-if="styles.isBuiltIn" class="edit-style__built-in">
          <code class="edit-style__key-name">{{ styles.key }}</code>
          <span>{{ t("editStyleDialog.builtInHint") }}</span>
        </p>
        <TextField
          v-else
          v-model="styles.key"
          class="edit-style__key-field"
          :autofocus="styles.caretRequest === null"
          :label="t('editStyleDialog.key')"
          :error="keyError"
          code
        />
        <StylePreview class="edit-style__preview" :content="{ style: styles.style }" :title="styles.key" />
      </div>
    </template>
    <form :id="formId" class="edit-style" @submit.prevent="styles.save">
      <StyleFields
        v-model:source="styles.style"
        :defaults="styles.defaults"
        :properties="ALL_STYLE_PROPERTIES"
        :groups="TAB_GROUPS[tab]"
        :own-key="styles.editedKey ?? undefined"
      />
      <FieldGroup>
        <ScriptField
          v-model="styles.style"
          :label="t('editStyleDialog.expression')"
          :hint="t('editStyleDialog.expressionHint', { example: '{borderWidth: 1, boxBackground: #color.paper}' })"
          :error="expressionError"
          :autofocus="styles.caretRequest !== null"
          :caret="styles.caretRequest?.caret"
          data-field="style"
          mode="expression"
          type="map"
          style-place="element"
        />
      </FieldGroup>
    </form>
    <template #footer>
      <AppButton v-if="styles.isBuiltIn" class="edit-style__remove" :icon="IconRotateCcw" :disabled="styles.isDefault" @click="styles.resetToDefault">
        {{ t("common.resetToDefault") }}
      </AppButton>
      <AppButton v-else-if="!styles.isAdding" class="edit-style__remove" variant="danger" :icon="IconTrash" @click="styles.remove">
        {{ t("editStyleDialog.remove") }}
      </AppButton>
      <AppButton @click="styles.cancel">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" type="submit" :form="formId" :disabled="!styles.canSave">
        {{ styles.isAdding ? t("editStyleDialog.add") : t("editStyleDialog.save") }}
      </AppButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmingRemoval"
      :title="t('editStyleDialog.removeUsedTitle')"
      :message="t('editStyleDialog.removeUsedMessage', { key: styles.editedKey ?? '' }, styles.editedUses.length)"
      :confirm-label="t('editStyleDialog.removeAnyway')"
      :cancel-label="t('common.cancel')"
      @confirm="styles.confirmRemove"
    >
      <UsesTree :uses="styles.editedUses" />
    </ConfirmDialog>
  </AppDialog>
</template>

<style lang="scss" scoped>
.edit-style {
  @include flex(column, flex-start, stretch, var(--space-xl));
}

// The key with a sample of the style as it is being edited.
.edit-style__key {
  @include flex(row, flex-start, flex-end, var(--space-md));
}

.edit-style__built-in {
  @include flex(row, flex-start, baseline, var(--space-xs));
  flex: 1 1 auto;
  flex-wrap: wrap;
  min-width: 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.edit-style__key-name {
  color: var(--color-text);
  font-family: var(--font-family-mono);
}

.edit-style__key-field {
  flex: 1 1 auto;
  min-width: 0;
}

.edit-style__preview {
  margin-bottom: var(--space-xs);
}

// Remove (or Reset to default) sits at the start, away from Cancel and Save.
.edit-style__remove {
  margin-inline-end: auto;
}
</style>
