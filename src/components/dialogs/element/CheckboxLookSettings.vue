<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import DisplayField from "@/components/dialogs/element/DisplayField.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import { useElementProperty } from "@/composables/use-element-property";
import type { ElementOfType } from "@/model/elements";

const props = defineProps<{
  element: ElementOfType<"checkbox">;
}>();

const { t } = useI18n();

const checkmark = useElementProperty(() => props.element, "checkmark");
</script>

<template>
  <div class="checkbox-look-settings">
    <DisplayField :element="element" />
    <CheckboxField v-model="checkmark" class="checkbox-look-settings__checkmark" :label="t('elementDialog.checkmark')" variant="switch" />
  </div>
</template>

<style lang="scss" scoped>
// Display and checkmark share a row when there is room, aligned on the text of the display buttons.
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
