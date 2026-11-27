<script lang="ts" setup>
import { useTemplateRef } from "vue";

import FormField from "@/components/ui/FormField.vue";

defineProps<{
  label: string;
  hint?: string;
  error?: string;
  placeholder?: string;
  hideLabel?: boolean;
  multiline?: boolean;
  code?: boolean;
}>();

const model = defineModel<string>({ required: true });

const input = useTemplateRef<HTMLInputElement | HTMLTextAreaElement>("input");

defineExpose({ control: input });
</script>

<template>
  <FormField :label="label" :hint="hint" :error="error" :hide-label="hideLabel">
    <template #default="{ control }">
      <textarea
        v-if="multiline"
        v-bind="control"
        ref="input"
        v-model="model"
        class="text-field text-field--multiline"
        :class="{ 'text-field--code': code }"
        :placeholder="placeholder"
        :spellcheck="!code"
      />
      <input
        v-else
        v-bind="control"
        ref="input"
        v-model="model"
        type="text"
        class="text-field"
        :class="{ 'text-field--code': code }"
        :placeholder="placeholder"
        :spellcheck="!code"
        :autocomplete="code ? 'off' : undefined"
      />
    </template>
    <template #after>
      <slot name="after" />
    </template>
  </FormField>
</template>

<style lang="scss" scoped>
.text-field {
  @include control;
  width: 100%;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &--multiline {
    field-sizing: content;
    min-height: calc(var(--control-height) * 2);
    max-height: 50dvh;
    padding-block: var(--space-xs);
    resize: vertical;
  }

  &--code {
    font-family: var(--font-family-mono);
    font-size: var(--font-size-sm);
  }
}
</style>
