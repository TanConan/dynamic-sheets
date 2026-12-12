<script lang="ts" setup>
import { useId, useTemplateRef } from "vue";

import FieldMarker, { fieldMarkerDescriptionIds, type FieldMarkerInfo } from "@/components/ui/FieldMarker.vue";
import FormField from "@/components/ui/FormField.vue";

const props = defineProps<{
  label: string;
  hint?: string;
  error?: string;
  placeholder?: string;
  hideLabel?: boolean;
  multiline?: boolean;
  code?: boolean;
  marker?: FieldMarkerInfo;
  autofocus?: boolean;
}>();

const model = defineModel<string>({ required: true });

const emit = defineEmits<{
  commit: [];
}>();

const input = useTemplateRef<HTMLInputElement | HTMLTextAreaElement>("input");
const markerId = useId();

function describedBy(controlDescription: string | undefined) {
  return (
    [props.marker === undefined ? undefined : fieldMarkerDescriptionIds(markerId, props.marker), controlDescription].filter(Boolean).join(" ") || undefined
  );
}

defineExpose({ control: input });
</script>

<template>
  <FormField :label="label" :hint="hint" :error="error" :hide-label="hideLabel">
    <template #default="{ control, labelId }">
      <span class="text-field-box" :class="{ 'text-field-box--marked': marker, 'text-field-box--multiline': multiline }">
        <span v-if="marker" class="text-field-box__marker">
          <FieldMarker :marker="marker" :popover-id="markerId" />
        </span>
        <textarea
          v-if="multiline"
          v-bind="control"
          ref="input"
          v-model="model"
          class="text-field text-field--multiline"
          :class="{ 'text-field--code': code }"
          :aria-labelledby="marker ? labelId : undefined"
          :aria-describedby="describedBy(control['aria-describedby'])"
          :placeholder="placeholder"
          :spellcheck="!code"
          :data-autofocus="autofocus || undefined"
          @change="emit('commit')"
        />
        <input
          v-else
          v-bind="control"
          ref="input"
          v-model="model"
          type="text"
          class="text-field"
          :class="{ 'text-field--code': code }"
          :aria-labelledby="marker ? labelId : undefined"
          :aria-describedby="describedBy(control['aria-describedby'])"
          :placeholder="placeholder"
          :spellcheck="!code"
          :autocomplete="code ? 'off' : undefined"
          :data-autofocus="autofocus || undefined"
          @change="emit('commit')"
        />
      </span>
    </template>
    <template #after>
      <slot name="after" />
    </template>
  </FormField>
</template>

<style lang="scss" scoped>
// A marker (e.g. `ƒx` for expression fields) sits inside the control at its start, so it is visible where you type.
.text-field-box {
  --marker-width: 2.25rem;
  --marker-height: 1.5rem;

  position: relative;
  display: block;
}

.text-field-box__marker {
  position: absolute;
  z-index: 1;
  top: calc((var(--control-height) - var(--marker-height)) / 2);
  inset-inline-start: calc(var(--space-2xs) + 1px);
  width: var(--marker-width);
  height: var(--marker-height);

  .text-field-box--multiline & {
    top: calc(var(--space-xs) + 1px);
  }
}

.text-field-box--marked .text-field {
  padding-inline-start: calc(var(--space-2xs) + var(--marker-width) + var(--space-xs));
}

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
