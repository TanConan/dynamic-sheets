<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import { useElementProperty } from "@/composables/use-element-property";
import { useFieldErrors } from "@/composables/use-field-errors";
import type { FillableElement } from "@/model/elements";

const props = defineProps<{
  element: FillableElement;
}>();

const ENABLED_WHEN_EXAMPLE = "arrows > 0";

const { t } = useI18n();
const enabledWhen = useElementProperty(() => props.element, "enabledWhen");
const { errors, message } = useFieldErrors(() => props.element.id);
</script>

<template>
  <ScriptField
    v-model="enabledWhen"
    :label="t('elementDialog.enabledWhen')"
    :hint="t('elementDialog.enabledWhenHint', { example: ENABLED_WHEN_EXAMPLE })"
    :error="message(errors.enabledWhen)"
    data-field="enabledWhen"
    mode="expression"
    type="boolean"
  />
</template>
