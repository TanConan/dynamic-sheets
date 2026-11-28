<script lang="ts" setup>
import { computed, useId } from "vue";

const props = defineProps<{
  label: string;
  hint?: string;
  error?: string;
  hideLabel?: boolean;
  inline?: boolean;
}>();

const emit = defineEmits<{
  labelClick: [];
}>();

const id = useId();
const labelId = `${id}-label`;
const hintId = `${id}-hint`;
const errorId = `${id}-error`;

const control = computed(() => ({
  id,
  "aria-describedby": [props.hint ? hintId : undefined, props.error ? errorId : undefined].filter(Boolean).join(" ") || undefined,
  "aria-invalid": props.error ? true : undefined,
}));

function handleClick(event: MouseEvent) {
  const controlElement = document.getElementById(id);
  if (event.target instanceof Node && controlElement?.contains(event.target)) {
    return;
  }
  emit("labelClick");
}
</script>

<template>
  <div class="form-field">
    <label :for="id" class="form-field__area" :class="{ 'form-field__area--inline': inline }" @click="handleClick">
      <span :id="labelId" class="form-field__label" :class="{ 'form-field__label--hidden': hideLabel }">{{ label }}</span>
      <slot :control="control" :label-id="labelId" />
    </label>
    <slot name="after" />
    <p v-if="hint" :id="hintId" class="form-field__hint">{{ hint }}</p>
    <p v-if="error" :id="errorId" class="form-field__error">{{ error }}</p>
  </div>
</template>

<style lang="scss" scoped>
.form-field {
  @include flex(column, flex-start, stretch, var(--space-2xs));
  min-width: 0;
}

// The whole area – label text, the gap and the control – is one click target.
.form-field__area {
  @include flex(column, flex-start, stretch, var(--space-2xs));

  &--inline {
    width: fit-content;
  }
}

.form-field__label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);

  &--hidden {
    @include visually-hidden;
  }
}

.form-field__hint,
.form-field__error {
  font-size: var(--font-size-xs);
}

.form-field__hint {
  color: var(--color-text-muted);
}

.form-field__error {
  color: var(--color-danger);
}
</style>
