<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import NumberField from "@/components/ui/NumberField.vue";
import SelectField from "@/components/ui/SelectField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useElementProperty } from "@/composables/use-element-property";
import { useFieldErrors } from "@/composables/use-field-errors";
import type { SheetElement } from "@/model/elements";
import type { Rect } from "@/model/layout";
import { useConfigurationStore } from "@/stores/configuration-store";
import { useDesignStore } from "@/stores/design-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: SheetElement;
}>();

const NO_GROUP = "";
const VISIBLE_WHEN_EXAMPLE = 'tab == "spells"';

const { t } = useI18n();
const configuration = useConfigurationStore();
const design = useDesignStore();
const sheetStore = useSheetStore();
const { errors, message } = useFieldErrors(() => props.element.id);

function rectProperty(key: keyof Rect, offset = 0) {
  return computed({
    get: () => props.element[key] + offset,
    set: (value: number) => {
      const { x, y, w, h } = props.element;
      configuration.resizeElement(props.element.id, { x, y, w, h, [key]: value - offset });
    },
  });
}

const column = rectProperty("x", 1);
const row = rectProperty("y", 1);
const width = rectProperty("w");
const height = rectProperty("h");
const visibleWhen = useElementProperty(() => props.element, "visibleWhen");

const group = computed({
  get: () => props.element.group ?? NO_GROUP,
  set: (groupId: string) => design.addToGroup([props.element.id], groupId === NO_GROUP ? null : groupId),
});

const groupOptions = computed((): ChoiceOption<string>[] => {
  const current = props.element.group;
  const offered = design.groupsOfferedFor([props.element.id]);
  const isAnonymous = current !== null && sheetStore.findGroupById(current) === undefined;
  return [
    { value: NO_GROUP, label: t("elementDialog.noGroup") },
    ...(isAnonymous ? [{ value: current, label: t("groups.anonymous") }] : []),
    ...offered.map((offeredGroup) => ({ value: offeredGroup.id, label: offeredGroup.key })),
  ];
});
</script>

<template>
  <NumberField v-model="column" :label="t('elementDialog.column')" :min="1" :max="sheetStore.grid.columns" />
  <NumberField v-model="row" :label="t('elementDialog.row')" :min="1" :max="sheetStore.grid.rows" />
  <NumberField v-model="width" :label="t('elementDialog.width')" :unit="t('elementDialog.cells')" :min="1" :max="sheetStore.grid.columns" />
  <NumberField v-model="height" :label="t('elementDialog.height')" :unit="t('elementDialog.cells')" :min="1" :max="sheetStore.grid.rows" />
  <SelectField
    v-model="group"
    class="layout-settings__wide"
    :label="t('elementDialog.group')"
    :hint="t('elementDialog.groupHint')"
    :options="groupOptions"
    data-field="group"
  />
  <ScriptField
    v-model="visibleWhen"
    class="layout-settings__wide"
    :label="t('elementDialog.visibleWhen')"
    :hint="t('elementDialog.visibleWhenHint', { example: VISIBLE_WHEN_EXAMPLE })"
    :error="message(errors.visibleWhen)"
    data-field="visibleWhen"
    mode="expression"
    type="boolean"
  />
</template>

<style lang="scss" scoped>
.layout-settings__wide {
  grid-column: 1 / -1;
}
</style>
