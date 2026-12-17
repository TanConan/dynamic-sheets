<script lang="ts" setup>
import { useId } from "vue";

import ListboxSelect, { type ListboxOption } from "@/components/ui/ListboxSelect.vue";
import { useForwardedAttrs } from "@/composables/use-forwarded-attrs";
import type { Display } from "@/script";

defineOptions({ inheritAttrs: false });

withDefaults(
  defineProps<{
    value: string;
    options: readonly ListboxOption[];
    display: Display<"choice">;
    orientation?: "horizontal" | "vertical";
    layout?: "fill" | "inline";
    label?: string;
    disabled?: boolean;
  }>(),
  { orientation: "horizontal", layout: "inline", label: undefined, disabled: false },
);

const emit = defineEmits<{
  change: [key: string];
}>();

defineSlots<{
  label?: (props: { option: ListboxOption }) => unknown;
}>();

const { rootClass, rootStyle, controlAttrs } = useForwardedAttrs();
const name = useId();
</script>

<template>
  <ListboxSelect
    v-if="display === 'dropdown'"
    v-bind="controlAttrs"
    class="sheet-choice sheet-choice--dropdown"
    :class="[`sheet-choice--${layout}`, rootClass]"
    :style="rootStyle"
    variant="sheet"
    :model-value="value"
    :options="options"
    :disabled="disabled || options.length === 0"
    :aria-label="label"
    @update:model-value="emit('change', $event)"
  >
    <template v-if="$slots.label" #label="{ option }">
      <slot name="label" :option="option" />
    </template>
  </ListboxSelect>
  <fieldset
    v-else
    v-bind="controlAttrs"
    class="sheet-choice"
    :class="[
      `sheet-choice--${display}`,
      `sheet-choice--${display === 'segment' ? 'horizontal' : orientation}`,
      { 'sheet-choice--disabled': disabled },
      rootClass,
    ]"
    :style="rootStyle"
    :disabled="disabled"
    :aria-label="label"
  >
    <label v-for="option in options" :key="option.value" class="sheet-choice__option" :title="display === 'segment' ? option.label : undefined">
      <input
        type="radio"
        class="sheet-choice__input"
        :name="name"
        :value="option.value"
        :checked="option.value === value"
        @change="emit('change', option.value)"
      />
      <span class="sheet-choice__label">
        <slot name="label" :option="option">{{ option.label }}</slot>
      </span>
    </label>
  </fieldset>
</template>

<style lang="scss" scoped>
// The choice of the sheet – used by choice elements and inline selections in textareas. It is shown as a dropdown,
// as radio buttons or as a segmented control (`display`); the parent sets its size. Gaps and the radio size are in em,
// so the control follows the font size of the element or of the running text around it.
.sheet-choice {
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: none;
}

// ListboxSelect draws the focus ring itself: this root is its root, so a ring set here would compete with its rule.
// Inline, the dropdown draws its own frame; filling an element, the element's border is its frame (`layout`).
.sheet-choice--dropdown {
  --listbox-select-padding: 0 0.3em;
  --listbox-select-focus-ring-offset: 1px;
}

.sheet-choice--dropdown.sheet-choice--inline {
  @include sheet-control-frame;
}

// The `background` style fills the chosen radio button or segment here; it is no marker behind the labels.
.sheet-choice--radio,
.sheet-choice--segment {
  --sheet-marker: initial;
}

.sheet-choice__option {
  min-width: 0;
  cursor: pointer;
}

// Locked by Enabled when: the native disabled fieldset disables its radio buttons, the control is dimmed.
.sheet-choice--disabled {
  opacity: 0.6;

  .sheet-choice__option {
    cursor: not-allowed;
  }
}

// Rows of radio buttons have no gap: the line height of the sheet already spaces them on the grid.
.sheet-choice--radio {
  display: inline-flex;
  gap: 0 0.8em;

  &.sheet-choice--vertical {
    flex-direction: column;
    align-items: var(--text-align, start);
  }

  &.sheet-choice--horizontal {
    flex-flow: row wrap;
    justify-content: var(--text-align, start);
    align-items: center;
  }

  // The label gives the option its baseline, so inline radio buttons line up with the running text.
  .sheet-choice__option {
    @include flex(row, flex-start, center, 0.3em);
  }

  .sheet-choice__label {
    align-self: baseline;
  }

  .sheet-choice__input {
    flex-shrink: 0;
    @include sheet-choice-input(0.2em, $round: true);
    width: 1em;
    height: 1em;
    border-radius: 50%;
  }
}

// One frame around equal segments; the chosen one is filled. The radio buttons are hidden, the focus ring goes
// around the whole control. Labels that do not fit are truncated.
.sheet-choice--segment {
  display: inline-grid;
  grid-auto-columns: 1fr;
  grid-auto-flow: column;
  @include sheet-control-frame;
  overflow: clip;

  &:has(:focus-visible) {
    @include focus-ring(1px);
  }

  .sheet-choice__option {
    @include flex(row, center, center);
    padding: 0 0.4em;

    & + .sheet-choice__option {
      border-inline-start: var(--sheet-frame-width) solid var(--sheet-border);
    }

    &:has(:checked) {
      background: $sheet-fill;
      color: var(--sheet-on-fill, var(--sheet-paper));
    }
  }

  .sheet-choice__input {
    @include visually-hidden;
  }

  .sheet-choice__label {
    @include truncate;
  }
}
</style>
