<script lang="ts" setup>
import { useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import CompletionList from "@/components/ui/CompletionList.vue";
import TextField from "@/components/ui/TextField.vue";
import { textControlTarget, useTemplateCompletion } from "@/composables/use-template-completion";
import type { CompletionMode } from "@/script/completion";

const props = defineProps<{
  label: string;
  mode: CompletionMode;
  hint?: string;
  error?: string;
  hideLabel?: boolean;
  multiline?: boolean;
}>();

const model = defineModel<string>({ required: true });

const { t } = useI18n();
const field = useTemplateRef("field");

const completion = useTemplateCompletion(
  () => {
    const control = field.value?.control;
    return control === null || control === undefined ? undefined : textControlTarget(control);
  },
  { mode: props.mode, allowDeclarations: false },
);
</script>

<template>
  <TextField ref="field" v-model="model" :label="label" :hint="hint" :error="error" :hide-label="hideLabel" :multiline="multiline" code>
    <template #after>
      <CompletionList
        :id="completion.listId"
        :items="completion.items.value"
        :active-index="completion.activeIndex.value"
        :anchor="completion.anchor.value"
        :label="t('completion.label')"
        @select="completion.accept"
      />
    </template>
  </TextField>
</template>
