<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import ElementProblems from "@/components/dialogs/element/ElementProblems.vue";
import LayoutSettings from "@/components/dialogs/element/LayoutSettings.vue";
import NameField from "@/components/dialogs/element/NameField.vue";
import NumberRangeSettings from "@/components/dialogs/element/NumberRangeSettings.vue";
import OptionsEditor from "@/components/dialogs/element/OptionsEditor.vue";
import TextContentSettings from "@/components/dialogs/element/TextContentSettings.vue";
import TextStyleSettings from "@/components/dialogs/element/TextStyleSettings.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import ChoiceField from "@/components/ui/ChoiceField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { isNamedElement, type ElementOfType } from "@/model/elements";
import { useDialogStore } from "@/stores/dialog-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconCircle from "~icons/lucide/circle";
import IconColumns3 from "~icons/lucide/columns-3";
import IconRows3 from "~icons/lucide/rows-3";
import IconSquare from "~icons/lucide/square";
import IconTrash from "~icons/lucide/trash";

type Appearance = ElementOfType<"checkbox">["appearance"];
type Orientation = ElementOfType<"radio-group">["orientation"];

const { t } = useI18n();
const dialogs = useDialogStore();
const sheetStore = useSheetStore();

const elementId = ref<string | null>(null);

watch(
  () => dialogs.current,
  (request) => {
    if (request?.kind === "element") {
      elementId.value = request.elementId;
    }
  },
  { immediate: true },
);

const element = computed(() => (elementId.value === null ? undefined : sheetStore.findElement(elementId.value)));

const open = computed({
  get: () => dialogs.isOpen("element"),
  set: (value: boolean) => {
    if (!value) {
      dialogs.requestClose();
    }
  },
});

const title = computed(() => (element.value === undefined ? "" : t(`elements.types.${element.value.type}`)));

const appearance = computed({
  get: () => (element.value?.type === "checkbox" ? element.value.appearance : "square"),
  set: (value: Appearance) => element.value !== undefined && sheetStore.updateElement(element.value.id, { appearance: value }),
});

const checkmark = computed({
  get: () => element.value?.type === "checkbox" && element.value.checkmark,
  set: (value: boolean) => element.value !== undefined && sheetStore.updateElement(element.value.id, { checkmark: value }),
});

const orientation = computed({
  get: () => (element.value?.type === "radio-group" ? element.value.orientation : "vertical"),
  set: (value: Orientation) => element.value !== undefined && sheetStore.updateElement(element.value.id, { orientation: value }),
});

const appearanceOptions = computed<ChoiceOption<Appearance>[]>(() => [
  { value: "square", label: t("elementDialog.square"), icon: IconSquare },
  { value: "circle", label: t("elementDialog.circle"), icon: IconCircle },
]);

const orientationOptions = computed<ChoiceOption<Orientation>[]>(() => [
  { value: "vertical", label: t("elementDialog.vertical"), icon: IconRows3 },
  { value: "horizontal", label: t("elementDialog.horizontal"), icon: IconColumns3 },
]);

function remove() {
  if (element.value !== undefined) {
    sheetStore.removeElements([element.value.id]);
  }
}
</script>

<template>
  <AppDialog v-model:open="open" guarded @close-request="dialogs.requestClose" :title="title">
    <div v-if="element" class="element-dialog">
      <ElementProblems :element-id="element.id" />

      <FieldGroup v-if="element.type === 'text' || element.type === 'label'" :legend="t('elementDialog.content')">
        <TextContentSettings :element="element" />
      </FieldGroup>

      <FieldGroup v-if="isNamedElement(element)" :legend="t('elementDialog.variable')">
        <NameField :element="element" />
        <NumberRangeSettings v-if="element.type === 'number'" :element="element" />
        <div v-if="element.type === 'checkbox'" class="element-dialog__checkbox-look">
          <ChoiceField v-model="appearance" :label="t('elementDialog.appearance')" :options="appearanceOptions" />
          <CheckboxField v-model="checkmark" class="element-dialog__checkmark" :label="t('elementDialog.checkmark')" variant="switch" />
        </div>
      </FieldGroup>

      <FieldGroup v-if="element.type === 'select' || element.type === 'radio-group'" :legend="t('elementDialog.options')">
        <OptionsEditor :element="element" />
        <ChoiceField v-if="element.type === 'radio-group'" v-model="orientation" :label="t('elementDialog.orientation')" :options="orientationOptions" />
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

// Shape and checkmark of a checkbox share a row when there is room, aligned on the text of the shape buttons.
.element-dialog__checkbox-look {
  display: flex;
  flex-wrap: wrap;
  align-items: last baseline;
  gap: var(--space-md) var(--space-xl);

  .element-dialog__checkmark {
    align-self: last baseline;
  }
}

.element-dialog__delete {
  margin-inline-end: auto;
  color: var(--color-danger);
}
</style>
