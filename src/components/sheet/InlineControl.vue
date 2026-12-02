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
    data-control
    :value="control.value"
    :range="control.range"
    :buttons="control.buttons"
    :label="control.name"
    @change="emit('change', control.valueSpan, $event)"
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
// Inline controls sit in the running text of a textarea: they keep the line height and follow the font size.
.inline-control {
  vertical-align: middle;
  font: inherit;
}

.inline-control--checkbox {
  margin: 0 0.1em;
}

.inline-control--number,
.inline-control--dropdown,
.inline-control--segment {
  height: 1.25em;
  line-height: 1;
}

.inline-control--dropdown {
  --listbox-select-align: center;
  min-width: 1.5em;
}

.inline-control--radio {
  margin: 0 0.1em;
}
</style>
