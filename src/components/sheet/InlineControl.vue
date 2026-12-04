<script lang="ts" setup>
import { computed } from "vue";

import SheetCheckbox from "@/components/ui/SheetCheckbox.vue";
import SheetChoice from "@/components/ui/SheetChoice.vue";
import SheetNumberInput from "@/components/ui/SheetNumberInput.vue";
import type { InlineControl, Span, Value } from "@/script";

const props = defineProps<{
  control: InlineControl;
}>();

const emit = defineEmits<{
  change: [span: Span, value: Value];
  preview: [span: Span, value: Value];
  cancel: [];
}>();

function toggle(checked: boolean) {
  const { control } = props;
  if (control.kind === "checkbox" && control.valueSpan !== undefined) {
    emit("change", control.valueSpan, checked);
  }
}

const choices = computed(() => (props.control.kind === "choice" ? props.control.choices.map((choice) => ({ value: choice.key, label: choice.label })) : []));

function choose(key: string) {
  const { control } = props;
  if (control.kind === "choice") {
    emit("change", control.valueSpan, key);
  }
}
</script>

<template>
  <SheetCheckbox
    v-if="control.kind === 'checkbox'"
    class="inline-control inline-control--checkbox"
    data-control
    :checked="control.checked"
    :display="control.display"
    :checkmark="control.checkmark"
    :disabled="control.valueSpan === undefined"
    :aria-label="control.name"
    @change="toggle"
  />

  <SheetNumberInput
    v-else-if="control.kind === 'number'"
    class="inline-control inline-control--number"
    :class="{ 'inline-control--bar': control.display === 'progress' }"
    :style="{ '--inline-bar-width': `${control.width}em` }"
    data-control
    :value="control.value"
    :range="control.range"
    :buttons="control.buttons"
    :display="control.display"
    :segments="control.segments"
    :label="control.name"
    @preview="emit('preview', control.valueSpan, $event)"
    @change="emit('change', control.valueSpan, $event)"
    @cancel="emit('cancel')"
  />

  <SheetChoice
    v-else
    class="inline-control"
    :class="`inline-control--${control.display}`"
    data-control
    :value="control.value"
    :options="choices"
    :display="control.display"
    :label="control.name"
    @change="choose"
  />
</template>

<style lang="scss" scoped>
// Inline controls sit in the running text of a textarea: they take its font and line height, and the text inside them
// sits on the baseline of the line, so a framed control is exactly one line high. Nothing may add height around that
// line: the frame is drawn without taking space (`sheet-control-frame`). The value inside a control is centered,
// independent of the alignment of the text around it.
.inline-control {
  --text-align: center;

  font: inherit;
  text-align: center;
}

// A checkbox has no text of its own: it is as large as the font and centered on the height of capital letters.
.inline-control--checkbox {
  --sheet-checkbox-size: 1em;

  margin: 0 0.1em;
  vertical-align: calc((1cap - var(--sheet-checkbox-size)) / 2);
}

// The value gives the control its baseline; the −/+ buttons stretch to its height.
.inline-control--number :deep(:is(.sheet-number-input__select, .sheet-number-input__input)) {
  align-self: baseline;
}

// A progress bar has no text: it is as high as capital letters and sits on the baseline. Its −/+ buttons get their
// baseline and their height of one line from an invisible character, like the value of a number gives them.
.inline-control--bar {
  align-items: baseline;
  margin: 0 0.1em;

  :deep(.sheet-number-input__bar) {
    flex: none;
    width: var(--inline-bar-width);
    height: 1cap;
  }

  :deep(.sheet-number-input__step::before) {
    content: "\200b";
  }
}

.inline-control--dropdown {
  --listbox-select-align: center;
  min-width: 1.5em;
}

.inline-control--radio {
  margin: 0 0.1em;
}
</style>
