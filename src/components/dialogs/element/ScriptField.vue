<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import CompletionList from "@/components/ui/CompletionList.vue";
import type { FieldMarkerInfo } from "@/components/ui/FieldMarker.vue";
import MarkupToolbar from "@/components/ui/MarkupToolbar.vue";
import TextField from "@/components/ui/TextField.vue";
import { textControlTarget } from "@/composables/template-target";
import { useMarkupToolbar } from "@/composables/use-markup-toolbar";
import { useTemplateCompletion } from "@/composables/use-template-completion";
import type { StylePlace, ValueType } from "@/script";
import type { CompletionMode } from "@/script/completion";

const props = defineProps<{
  label: string;
  mode: CompletionMode;
  type?: ValueType;
  hint?: string;
  error?: string;
  hideLabel?: boolean;
  multiline?: boolean;
  stylePlace?: StylePlace;
}>();

const model = defineModel<string>({ required: true });

const { t } = useI18n();
const field = useTemplateRef("field");

const marker = computed((): FieldMarkerInfo =>
  props.mode === "template"
    ? {
        symbol: "${}",
        title: t("scriptField.template.title"),
        description: t("scriptField.template.description", { braces: "${…}" }),
        example: "Total: ${price * 2}",
        type: props.type,
      }
    : {
        symbol: "ƒx",
        title: t("scriptField.expression.title"),
        description: t("scriptField.expression.description"),
        example: "price * 2",
        type: props.type,
      },
);

function target() {
  const control = field.value?.control;
  return control === null || control === undefined ? undefined : textControlTarget(control);
}

const completion = useTemplateCompletion(target, { mode: props.mode, allowDeclarations: false, stylePlace: props.stylePlace });
const markup = useMarkupToolbar(() => (props.mode === "template" ? target() : undefined), {
  allowDeclarations: false,
  hidden: () => completion.items.value.length > 0,
});
</script>

<template>
  <TextField ref="field" v-model="model" :label="label" :hint="hint" :error="error" :hide-label="hideLabel" :multiline="multiline" :marker="marker" code>
    <template #after>
      <CompletionList
        :id="completion.listId"
        :items="completion.items.value"
        :active-index="completion.activeIndex.value"
        :anchor="completion.anchor.value"
        :label="t('completion.label')"
        @select="completion.accept"
      />
      <MarkupToolbar :state="markup.state.value" :anchor="markup.anchor.value" :colors="markup.colors.value" @apply="markup.apply" />
    </template>
  </TextField>
</template>
