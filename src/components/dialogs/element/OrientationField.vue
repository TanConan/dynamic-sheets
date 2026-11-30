<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ChoiceField from "@/components/ui/ChoiceField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useElementProperty } from "@/composables/use-element-property";
import type { ElementOfType } from "@/model/elements";
import IconColumns3 from "~icons/lucide/columns-3";
import IconRows3 from "~icons/lucide/rows-3";

type Element = ElementOfType<"radio-group">;

const props = defineProps<{
  element: Element;
}>();

const { t } = useI18n();

const orientation = useElementProperty(() => props.element, "orientation");

const orientationOptions = computed<ChoiceOption<Element["orientation"]>[]>(() => [
  { value: "vertical", label: t("elementDialog.vertical"), icon: IconRows3 },
  { value: "horizontal", label: t("elementDialog.horizontal"), icon: IconColumns3 },
]);
</script>

<template>
  <ChoiceField v-model="orientation" :label="t('elementDialog.orientation')" :options="orientationOptions" />
</template>
