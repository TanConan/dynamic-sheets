<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import TextField from "@/components/ui/TextField.vue";
import { useDraft } from "@/composables/use-draft";
import { useVariableNameMessage } from "@/composables/use-variable-name-message";
import { isNameOptional, type NamedElement } from "@/model/elements";
import { useConfigurationStore } from "@/stores/configuration-store";

const props = defineProps<{
  element: NamedElement;
}>();

const { t } = useI18n();
const configuration = useConfigurationStore();
const nameMessage = useVariableNameMessage();

const { value: name, apply } = useDraft(
  () => props.element.name,
  (next) => configuration.renameVariable(props.element.id, next),
);

const optional = computed(() => isNameOptional(props.element));

const error = computed(() => {
  const problem = configuration.nameProblem(props.element, name.value);
  return problem === undefined ? undefined : nameMessage(problem, name.value);
});
</script>

<template>
  <TextField
    v-model="name"
    :label="t('elementDialog.name')"
    :hint="optional ? t('elementDialog.optionalNameHint') : t('elementDialog.nameHint')"
    :error="error"
    code
    @commit="apply"
  />
</template>
