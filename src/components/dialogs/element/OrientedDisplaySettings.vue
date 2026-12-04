<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import DisplayField from "@/components/dialogs/element/DisplayField.vue";
import ChoiceField from "@/components/ui/ChoiceField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useElementProperty } from "@/composables/use-element-property";
import { usesOrientation, type OrientedElement, type Orientation } from "@/model/elements";
import IconColumns3 from "~icons/lucide/columns-3";
import IconRows3 from "~icons/lucide/rows-3";

const props = defineProps<{
  element: OrientedElement;
}>();

const { t } = useI18n();

const orientation = useElementProperty(() => props.element, "orientation");

const orientationOptions = computed<ChoiceOption<Orientation>[]>(() => [
  { value: "vertical", label: t("elementDialog.vertical"), icon: IconRows3 },
  { value: "horizontal", label: t("elementDialog.horizontal"), icon: IconColumns3 },
]);
</script>

<template>
  <div class="oriented-display-settings">
    <DisplayField :element="element" />
    <ChoiceField v-if="usesOrientation(element)" v-model="orientation" :label="t('elementDialog.orientation')" :options="orientationOptions" />
  </div>
</template>

<style lang="scss" scoped>
// Display and orientation share a row when there is room.
.oriented-display-settings {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-md) var(--space-xl);
}
</style>
