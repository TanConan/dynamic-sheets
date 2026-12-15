<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import { useElementProperty } from "@/composables/use-element-property";
import { useFieldErrors } from "@/composables/use-field-errors";
import type { ElementOfType } from "@/model/elements";

const props = defineProps<{
  element: ElementOfType<"number">;
}>();

const { t } = useI18n();

const decimals = useElementProperty(() => props.element, "decimals");
const unit = useElementProperty(() => props.element, "unit");
const sign = useElementProperty(() => props.element, "sign");
const grouping = useElementProperty(() => props.element, "grouping");
const { errors, message } = useFieldErrors(() => props.element.id);
</script>

<template>
  <div class="number-format-settings">
    <ScriptField
      v-model="decimals"
      :label="t('elementDialog.decimals')"
      :hint="t('elementDialog.decimalsHint')"
      :error="message(errors.decimals)"
      data-field="decimals"
      mode="expression"
      type="number"
    />
    <ScriptField
      v-model="unit"
      :label="t('elementDialog.unit')"
      :hint="t('elementDialog.unitHint')"
      :error="message(errors.unit)"
      data-field="unit"
      mode="template"
    />
  </div>
  <CheckboxField v-model="sign" :label="t('elementDialog.sign')" variant="switch" />
  <CheckboxField v-model="grouping" :label="t('elementDialog.grouping')" variant="switch" />
</template>

<style lang="scss" scoped>
.number-format-settings {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-sm);
  align-items: start;
}
</style>
