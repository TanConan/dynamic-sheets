<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import CheckboxField from "@/components/ui/CheckboxField.vue";
import ChoiceField from "@/components/ui/ChoiceField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useElementProperty } from "@/composables/use-element-property";
import type { ElementOfType } from "@/model/elements";
import IconCircle from "~icons/lucide/circle";
import IconSquare from "~icons/lucide/square";

type Element = ElementOfType<"checkbox">;

const props = defineProps<{
  element: Element;
}>();

const { t } = useI18n();

const appearance = useElementProperty(() => props.element, "appearance");
const checkmark = useElementProperty(() => props.element, "checkmark");

const appearanceOptions = computed<ChoiceOption<Element["appearance"]>[]>(() => [
  { value: "square", label: t("elementDialog.square"), icon: IconSquare },
  { value: "circle", label: t("elementDialog.circle"), icon: IconCircle },
]);
</script>

<template>
  <div class="checkbox-look-settings">
    <ChoiceField v-model="appearance" :label="t('elementDialog.appearance')" :options="appearanceOptions" />
    <CheckboxField v-model="checkmark" class="checkbox-look-settings__checkmark" :label="t('elementDialog.checkmark')" variant="switch" />
  </div>
</template>

<style lang="scss" scoped>
// Shape and checkmark share a row when there is room, aligned on the text of the shape buttons.
.checkbox-look-settings {
  display: flex;
  flex-wrap: wrap;
  align-items: last baseline;
  gap: var(--space-md) var(--space-xl);

  .checkbox-look-settings__checkmark {
    align-self: last baseline;
  }
}
</style>
