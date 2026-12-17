<script lang="ts" setup>
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import ButtonSettings from "@/components/dialogs/element/ButtonSettings.vue";
import DisplayField from "@/components/dialogs/element/DisplayField.vue";
import ElementProblems from "@/components/dialogs/element/ElementProblems.vue";
import EnabledWhenField from "@/components/dialogs/element/EnabledWhenField.vue";
import ImageSettings from "@/components/dialogs/element/ImageSettings.vue";
import LayoutSettings from "@/components/dialogs/element/LayoutSettings.vue";
import NameField from "@/components/dialogs/element/NameField.vue";
import NumberFormatSettings from "@/components/dialogs/element/NumberFormatSettings.vue";
import NumberRangeSettings from "@/components/dialogs/element/NumberRangeSettings.vue";
import OrientedDisplaySettings from "@/components/dialogs/element/OrientedDisplaySettings.vue";
import OptionsEditor from "@/components/dialogs/element/OptionsEditor.vue";
import ShapeSettings from "@/components/dialogs/element/ShapeSettings.vue";
import StyleSettings from "@/components/dialogs/element/StyleSettings.vue";
import EditImageDialog from "@/components/dialogs/resources/EditImageDialog.vue";
import TextContentSettings from "@/components/dialogs/element/TextContentSettings.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { focusTextControl, TEXT_CONTROLS } from "@/components/ui/text-control";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { elementDialogTabOf, elementDialogTabs, isFillableElement, isNamedElement, type ElementDialogTab, type SheetElement } from "@/model/elements";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore, type FieldFocus } from "@/stores/dialog-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconImage from "~icons/lucide/image";
import IconLayoutGrid from "~icons/lucide/layout-grid";
import IconList from "~icons/lucide/list";
import IconMousePointerClick from "~icons/lucide/mouse-pointer-click";
import IconPalette from "~icons/lucide/palette";
import IconShapes from "~icons/lucide/shapes";
import IconTrash from "~icons/lucide/trash";
import IconType from "~icons/lucide/type";
import IconVariable from "~icons/lucide/variable";

const TAB_ICONS = {
  content: IconType,
  image: IconImage,
  shape: IconShapes,
  variable: IconVariable,
  button: IconMousePointerClick,
  options: IconList,
  style: IconPalette,
  layout: IconLayoutGrid,
} as const;

const { t } = useI18n();
const dialogs = useDialogStore();
const design = useDesignStore();
const sheetStore = useSheetStore();
const script = useScriptStore();

const elementId = ref<string | null>(null);
const tab = ref<ElementDialogTab>("content");
const lastUsedTab = ref<ElementDialogTab>();
const body = useTemplateRef("body");

const element = computed(() => (elementId.value === null ? undefined : sheetStore.findElement(elementId.value)));

const tabsWithProblems = computed(() => {
  const current = element.value;
  return new Set(
    current === undefined ? [] : script.problemsOf(current.id).flatMap(({ field }) => (field === undefined ? [] : [elementDialogTabOf(field, current.type)])),
  );
});

const tabs = computed<ChoiceOption<ElementDialogTab>[]>(() =>
  element.value === undefined
    ? []
    : elementDialogTabs(element.value.type).map((value) => ({
        value,
        label: t(`elementDialog.tabs.${value}`),
        icon: TAB_ICONS[value],
        ...(tabsWithProblems.value.has(value) ? { tone: "danger" as const } : {}),
      })),
);

watch(
  () => dialogs.current,
  async (request) => {
    if (request?.kind !== "element") {
      return;
    }
    elementId.value = request.elementId;
    const opened = sheetStore.findElement(request.elementId);
    if (opened === undefined) {
      return;
    }
    tab.value = request.tab ?? openingTab(opened);
    if (request.focus !== undefined) {
      await showField(request.focus);
    }
  },
  { immediate: true },
);

function openingTab(opened: SheetElement): ElementDialogTab {
  const available = elementDialogTabs(opened.type);
  const lastUsed = lastUsedTab.value;
  return lastUsed !== undefined && available.includes(lastUsed) ? lastUsed : (available[0] ?? "layout");
}

function selectTab(next: ElementDialogTab | undefined) {
  if (next !== undefined) {
    tab.value = next;
    lastUsedTab.value = next;
  }
}

async function showField({ field, caret }: FieldFocus) {
  if (element.value === undefined) {
    return;
  }
  tab.value = elementDialogTabOf(field, element.value.type);
  await nextTick();
  const control = body.value?.querySelector(`[data-field="${CSS.escape(field)}"]`)?.querySelector<HTMLElement>(TEXT_CONTROLS);
  if (control !== null && control !== undefined) {
    focusTextControl(control, caret === undefined ? undefined : { start: caret, end: caret });
  }
}

const open = useDialogOpen("element");

const title = computed(() => (element.value === undefined ? "" : t(`elements.types.${element.value.type}`)));

function remove() {
  if (element.value !== undefined) {
    design.removeElements([element.value.id]);
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="title" :tabs="tabs" :tabs-label="t('elementDialog.tabList')" :tab="tab" @update:tab="selectTab">
    <template #aboveTabs>
      <ElementProblems v-if="element" :element-id="element.id" @locate="showField({ field: $event })" />
    </template>

    <div v-if="element" ref="body" class="element-dialog">
      <FieldGroup v-if="tab === 'content' && (element.type === 'text' || element.type === 'label')">
        <TextContentSettings :element="element" />
      </FieldGroup>

      <FieldGroup v-else-if="tab === 'image' && element.type === 'image'">
        <ImageSettings :element="element" />
      </FieldGroup>

      <FieldGroup v-else-if="tab === 'variable' && isNamedElement(element)">
        <NameField :element="element" data-field="name" />
        <OrientedDisplaySettings v-if="element.type === 'number' || element.type === 'choice'" :element="element" />
        <NumberRangeSettings v-if="element.type === 'number'" :element="element" />
        <NumberFormatSettings v-if="element.type === 'number'" :element="element" />
        <DisplayField v-if="element.type === 'checkbox'" :element="element" icon-only />
        <EnabledWhenField v-if="isFillableElement(element)" :element="element" />
      </FieldGroup>

      <FieldGroup v-else-if="tab === 'button' && element.type === 'button'">
        <ButtonSettings :element="element" />
      </FieldGroup>

      <FieldGroup v-else-if="tab === 'options' && element.type === 'choice'">
        <OptionsEditor :element="element" />
      </FieldGroup>

      <FieldGroup v-else-if="tab === 'shape' && element.type === 'shape'">
        <ShapeSettings :element="element" />
      </FieldGroup>

      <StyleSettings v-else-if="tab === 'style'" :element="element" />

      <FieldGroup v-else-if="tab === 'layout'" :columns="2">
        <LayoutSettings :element="element" />
      </FieldGroup>
    </div>

    <template #footer>
      <AppButton class="element-dialog__delete" variant="ghost" :icon="IconTrash" @click="remove">{{ t("design.delete") }}</AppButton>
      <AppButton variant="primary" @click="dialogs.close">{{ t("common.done") }}</AppButton>
    </template>
    <EditImageDialog host="element" />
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
