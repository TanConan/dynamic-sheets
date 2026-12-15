<script lang="ts" setup>
import { useTemplateRef } from "vue";

import ScriptInput from "@/components/sheet/ScriptInput.vue";
import FormField from "@/components/ui/FormField.vue";
import type { ScriptError } from "@/script";
import type { BodyCompletionContext } from "@/script/completion";

const props = defineProps<{
  label: string;
  signature: string;
  errors: readonly ScriptError[];
  body: () => BodyCompletionContext;
  hint?: string;
  autofocus?: boolean;
  caret?: number;
}>();

const model = defineModel<string>({ required: true });

const input = useTemplateRef("input");

function controlAttrs(control: { id: string; "aria-describedby"?: string }, labelId: string) {
  return {
    id: control.id,
    "aria-labelledby": labelId,
    "aria-describedby": control["aria-describedby"],
    "data-autofocus": props.autofocus || undefined,
    "data-caret": props.autofocus && props.caret !== undefined ? String(props.caret) : undefined,
  };
}

function select(selection: { start: number; end: number }) {
  input.value?.focus(selection);
}

defineExpose({ select });
</script>

<template>
  <FormField :label="label" :hint="hint">
    <template #default="{ control, labelId }">
      <span class="function-body-field" @click.self="input?.focus()">
        <span class="function-body-field__frame">{{ signature }}</span>
        <ScriptInput
          ref="input"
          v-model="model"
          class="function-body-field__input"
          mode="body"
          :body="body"
          :errors="errors"
          multiline
          :control-attrs="controlAttrs(control, labelId)"
        />
        <span class="function-body-field__frame">}</span>
      </span>
    </template>
  </FormField>
</template>

<style lang="scss" scoped>
// The body of a function inside its frame: the signature above it and the closing brace below it, greyed out, so only
// the body is typed. The body sits one level (two characters) inside them.
.function-body-field {
  @include control;
  display: flex;
  flex-direction: column;
  padding-block: var(--space-xs);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-base);
  cursor: text;

  &:has(.function-body-field__input:focus-within) {
    @include focus-ring(-1px);
    border-color: var(--color-focus-ring);
  }
}

.function-body-field__frame {
  color: var(--color-text-muted);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.function-body-field__input {
  --script-editor-padding: 0 0 0 2ch;
  --script-editor-min-height: calc(var(--control-height) * 3);
}
</style>
