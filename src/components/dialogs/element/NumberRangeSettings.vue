<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import CheckboxField from "@/components/ui/CheckboxField.vue";
import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import { useElementProperty } from "@/composables/use-element-property";
import { useFieldErrors } from "@/composables/use-field-errors";
import type { ElementOfType } from "@/model/elements";

const props = defineProps<{
  element: ElementOfType<"number">;
}>();

const { t } = useI18n();

const min = useElementProperty(() => props.element, "min");
const max = useElementProperty(() => props.element, "max");
const step = useElementProperty(() => props.element, "step");
const segments = useElementProperty(() => props.element, "segments");
const stepButtons = useElementProperty(() => props.element, "stepButtons");
const { errors, message } = useFieldErrors(() => props.element.id);
</script>

<template>
  <div class="number-range-settings">
    <div class="number-range-settings__fields">
      <ScriptField v-model="min" :label="t('elementDialog.min')" :error="message(errors.min)" data-field="min" mode="expression" type="number" />
      <ScriptField v-model="max" :label="t('elementDialog.max')" :error="message(errors.max)" data-field="max" mode="expression" type="number" />
      <ScriptField v-model="step" :label="t('elementDialog.step')" :error="message(errors.step)" data-field="step" mode="expression" type="number" />
      <ScriptField
        v-if="element.display === 'progress'"
        v-model="segments"
        :label="t('elementDialog.segments')"
        :error="message(errors.segments)"
        data-field="segments"
        mode="expression"
        type="number"
      />
    </div>
    <p class="number-range-settings__hint">{{ t("elementDialog.rangeHint", { plain: "quantity * 2", wrapped: "${quantity * 2}" }) }}</p>
  </div>
  <CheckboxField v-model="stepButtons" :label="t('elementDialog.stepButtons')" variant="switch" />
</template>

<style lang="scss" scoped>
// The hint belongs to the range fields together, so it sits closer to them than the next field of the group.
.number-range-settings {
  @include flex(column, flex-start, stretch, var(--space-xs));
}

.number-range-settings__fields {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-sm);
}

.number-range-settings__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
