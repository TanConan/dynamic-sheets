<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import TextField from "@/components/ui/TextField.vue";
import { useElementProperty } from "@/composables/use-element-property";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { NamedElement } from "@/model/elements";
import { isReservedName, isValidIdentifier, scriptError } from "@/script";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  element: NamedElement;
  optional?: boolean;
}>();

const { t } = useI18n();
const script = useScriptStore();
const errorMessage = useScriptErrorMessage();

const name = useElementProperty(() => props.element, "name");

const error = computed(() => {
  const value = name.value;
  if (value === "") {
    return props.optional ? undefined : t("elementDialog.nameRequired");
  }
  if (!isValidIdentifier(value)) {
    return errorMessage(scriptError("invalidName", { name: value }));
  }
  if (isReservedName(value)) {
    return errorMessage(scriptError("reservedName", { name: value }));
  }
  if ((script.evaluation.variables.get(value)?.definitions.length ?? 0) > 1) {
    return errorMessage(scriptError("duplicateDeclaration", { name: value }));
  }
  return undefined;
});
</script>

<template>
  <TextField
    v-model="name"
    :label="t('elementDialog.name')"
    :hint="optional ? t('elementDialog.optionalNameHint') : t('elementDialog.nameHint')"
    :error="error"
    code
  />
</template>
