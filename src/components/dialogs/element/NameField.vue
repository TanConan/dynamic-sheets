<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import TextField from "@/components/ui/TextField.vue";
import { useDraft } from "@/composables/use-draft";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { isNameOptional, type NamedElement } from "@/model/elements";
import { useDesignStore } from "@/stores/design-store";

const props = defineProps<{
  element: NamedElement;
}>();

const { t } = useI18n();
const design = useDesignStore();
const errorMessage = useScriptErrorMessage();

const { value: name, apply } = useDraft(
  () => props.element.name,
  (next) => design.renameVariable(props.element.id, next),
);

const optional = computed(() => isNameOptional(props.element));

const error = computed(() => {
  const problem = design.nameProblem(props.element, name.value);
  if (problem === undefined) {
    return undefined;
  }
  return problem === "required" ? t("elementDialog.nameRequired") : errorMessage(problem);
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
