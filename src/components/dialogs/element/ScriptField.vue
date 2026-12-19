<script lang="ts" setup>
import { computed, useId, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import ScriptInput from "@/components/sheet/ScriptInput.vue";
import FieldMarker, { fieldMarkerDescriptionIds, type FieldMarkerInfo } from "@/components/ui/FieldMarker.vue";
import FormField from "@/components/ui/FormField.vue";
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
  blocks?: boolean;
  stylePlace?: StylePlace;
  autofocus?: boolean;
  caret?: number;
}>();

const model = defineModel<string>({ required: true });

const { t } = useI18n();
const markerId = useId();
const input = useTemplateRef("input");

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

function controlAttrs(control: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }, labelId: string) {
  return {
    id: control.id,
    "aria-labelledby": labelId,
    "aria-describedby": [fieldMarkerDescriptionIds(markerId, marker.value), control["aria-describedby"]].filter(Boolean).join(" "),
    "aria-invalid": control["aria-invalid"] ? "true" : undefined,
    "aria-multiline": props.multiline ? "true" : "false",
    "data-autofocus": props.autofocus || undefined,
    "data-caret": props.autofocus && props.caret !== undefined ? String(props.caret) : undefined,
  };
}
</script>

<template>
  <FormField :label="label" :hint="hint" :error="error" :hide-label="hideLabel">
    <template #default="{ control, labelId }">
      <span
        class="script-field"
        :class="{ 'script-field--multiline': multiline, 'script-field--code': mode !== 'template', 'script-field--invalid': error }"
        @click.self="input?.focus()"
      >
        <span class="script-field__marker">
          <FieldMarker :marker="marker" :popover-id="markerId" />
        </span>
        <ScriptInput
          ref="input"
          v-model="model"
          class="script-field__input"
          :mode="mode"
          :style-place="stylePlace"
          :multiline="multiline"
          :blocks="blocks"
          :control-attrs="controlAttrs(control, labelId)"
        />
      </span>
    </template>
  </FormField>
</template>

<style lang="scss" scoped>
// A script field: the `${}` or `ƒx` marker at the start, where you type, and the editor next to it. The frame is drawn
// here; the editor has none.
.script-field {
  @include control;
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  padding-inline-start: var(--space-2xs);
  line-height: var(--line-height-base);
  cursor: text;

  &:has(.script-field__input:focus-within) {
    @include focus-ring(-1px);
    border-color: var(--color-focus-ring);
  }

  &--invalid {
    border-color: var(--color-danger);
  }

  &--code {
    font-family: var(--font-family-mono);
    font-size: var(--font-size-sm);
  }

  &--multiline {
    align-items: flex-start;
    min-height: calc(var(--control-height) * 2);
    padding-block: var(--space-xs);
  }
}

.script-field__marker {
  flex: none;
  width: 2.25rem;
  height: 1.5rem;
}

.script-field__input {
  flex: 1 1 auto;
  min-width: 0;

  .script-field--multiline & {
    --script-editor-min-height: calc(var(--control-height) * 2 - 2 * var(--space-xs) - 2px);
    --script-editor-max-height: 50dvh;
  }
}
</style>
