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
  &--checkbox {
    @include checkbox-box;
  }

  &--switch {
    @include toggle-input;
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
