<script lang="ts" setup>
import { useId } from "vue";

import { preventLabelActivation } from "@/components/ui/interactive";

withDefaults(
  defineProps<{
    label: string;
    hint?: string;
    variant?: "checkbox" | "switch";
    disabled?: boolean;
  }>(),
  { hint: undefined, variant: "checkbox", disabled: false },
);

const model = defineModel<boolean>({ required: true });

const hintId = useId();
</script>

<template>
  <label class="checkbox-field" @click="preventLabelActivation">
    <input
      v-model="model"
      type="checkbox"
      class="checkbox-field__input"
      :class="`checkbox-field__input--${variant}`"
      :disabled="disabled"
      :aria-describedby="hint ? hintId : undefined"
    />
    <span class="checkbox-field__text">
      <span class="checkbox-field__label">{{ label }}</span>
      <span v-if="hint" :id="hintId" class="checkbox-field__hint">{{ hint }}</span>
    </span>
  </label>
</template>

<style lang="scss" scoped>
.checkbox-field {
  --checkbox-size: 1.25rem;
  // Extra hit area of the box on touch screens (the input's ::after), added evenly above and below.
  --touch-extension: calc((var(--control-height) - var(--checkbox-size)) / 2);

  @include flex(row, flex-start, flex-start, var(--space-sm));
  align-self: start;
  width: fit-content;
}

.checkbox-field__text {
  @include flex(column, flex-start, flex-start);
  padding-top: 1px;
}

.checkbox-field__label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.checkbox-field__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

// Only the box toggles (clicking the text does nothing); on touch screens it gets an invisible, larger hit area.
.checkbox-field__input {
  position: relative;
  flex-shrink: 0;
  margin: 0;
  appearance: none;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--easing-standard),
    border-color var(--duration-fast) var(--easing-standard);

  &:checked {
    border-color: var(--color-primary);
    background-color: var(--color-primary);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  @media (pointer: coarse) {
    &::after {
      content: "";
      position: absolute;
      inset: calc(-1 * var(--touch-extension)) calc(-1 * var(--space-xs));
    }
  }

  &--checkbox {
    width: var(--checkbox-size);
    height: var(--checkbox-size);
    border-radius: var(--radius-sm);

    &:checked {
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E");
      background-position: center;
      background-size: 80%;
      background-repeat: no-repeat;
    }
  }

  &--switch {
    position: relative;
    width: 2.25rem;
    height: 1.25rem;
    border-radius: var(--radius-full);
    background: var(--color-border-strong);

    &::before {
      content: "";
      position: absolute;
      inset: 1px auto 1px 1px;
      aspect-ratio: 1;
      border-radius: 50%;
      background: var(--color-neutral-0);
      box-shadow: var(--shadow-sm);
      transition: translate var(--duration-fast) var(--easing-standard);
    }

    &:checked::before {
      translate: 1rem 0;
    }
  }
}
</style>
