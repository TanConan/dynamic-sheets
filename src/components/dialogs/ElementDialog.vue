<script lang="ts" setup>
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import DisplayField from "@/components/dialogs/element/DisplayField.vue";
import ElementProblems from "@/components/dialogs/element/ElementProblems.vue";
import LayoutSettings from "@/components/dialogs/element/LayoutSettings.vue";
import NameField from "@/components/dialogs/element/NameField.vue";
import NumberRangeSettings from "@/components/dialogs/element/NumberRangeSettings.vue";
import OrientedDisplaySettings from "@/components/dialogs/element/OrientedDisplaySettings.vue";
import OptionsEditor from "@/components/dialogs/element/OptionsEditor.vue";
import TextContentSettings from "@/components/dialogs/element/TextContentSettings.vue";
import TextStyleSettings from "@/components/dialogs/element/TextStyleSettings.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { isNamedElement } from "@/model/elements";
import { useDialogStore, type FieldFocus } from "@/stores/dialog-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconTrash from "~icons/lucide/trash";

const { t } = useI18n();
const dialogs = useDialogStore();
const sheetStore = useSheetStore();

const elementId = ref<string | null>(null);
const body = useTemplateRef("body");

watch(
  () => dialogs.current,
  async (request) => {
    if (request?.kind !== "element") {
      return;
    }
    elementId.value = request.elementId;
    if (request.focus !== undefined) {
      await nextTick();
      focusField(request.focus);
    }
  },
  { immediate: true },
);

function focusField({ field, caret }: FieldFocus) {
  const control = body.value?.querySelector(`[data-field="${CSS.escape(field)}"]`)?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea");
  if (control === null || control === undefined) {
    return;
  }
  control.focus();
  if (caret !== undefined) {
    control.setSelectionRange(caret, caret);
  }
}

const element = computed(() => (elementId.value === null ? undefined : sheetStore.findElement(elementId.value)));

const open = useDialogOpen("element");

const title = computed(() => (element.value === undefined ? "" : t(`elements.types.${element.value.type}`)));

function remove() {
  if (element.value !== undefined) {
    sheetStore.removeElements([element.value.id]);
  }
}
</script>

<template>
  <AppDialog v-model:open="open" guarded @close-request="dialogs.requestClose" :title="title">
    <div v-if="element" ref="body" class="element-dialog">
      <ElementProblems :element-id="element.id" />

      <FieldGroup v-if="element.type === 'text' || element.type === 'label'" :legend="t('elementDialog.content')">
        <TextContentSettings :element="element" />
      </FieldGroup>

      <FieldGroup v-if="isNamedElement(element)" :legend="t('elementDialog.variable')">
        <NameField :element="element" data-field="name" />
        <OrientedDisplaySettings v-if="element.type === 'number' || element.type === 'choice'" :element="element" />
        <NumberRangeSettings v-if="element.type === 'number'" :element="element" />
        <DisplayField v-if="element.type === 'checkbox'" :element="element" icon-only />
      </FieldGroup>

      <FieldGroup v-if="element.type === 'choice'" :legend="t('elementDialog.options')">
        <OptionsEditor :element="element" />
      </FieldGroup>

      <FieldGroup v-if="'style' in element" :legend="t('elementDialog.textStyle')" :columns="2">
        <TextStyleSettings :element="element" />
      </FieldGroup>

      <FieldGroup :legend="t('elementDialog.layout')" :columns="2">
        <LayoutSettings :element="element" />
      </FieldGroup>
    </div>

    <template #footer>
      <AppButton class="element-dialog__delete" variant="ghost" :icon="IconTrash" @click="remove">{{ t("design.delete") }}</AppButton>
      <AppButton variant="primary" @click="dialogs.done">{{ t("common.done") }}</AppButton>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
.element-dialog {
  @include flex(column, flex-start, stretch, var(--space-xl));
}

.element-dialog__delete {
  margin-inline-end: auto;
  color: var(--color-danger);
}
</style>
