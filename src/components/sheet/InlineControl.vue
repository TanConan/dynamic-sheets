<script lang="ts" setup>
import { computed } from "vue";

import ListboxSelect from "@/components/ui/ListboxSelect.vue";
import SheetCheckbox from "@/components/ui/SheetCheckbox.vue";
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

const choices = computed(() => (props.control.kind === "select" ? props.control.choices.map((choice) => ({ value: choice.key, label: choice.label })) : []));

function choose(key: string) {
  const { control } = props;
  if (control.kind === "select") {
    emit("change", control.valueSpan, key);
  }
}
</script>

<template>
  <SheetCheckbox
    v-if="control.kind === 'checkbox'"
    class="inline-control inline-control--checkbox"
    :checked="control.checked"
    :shape="control.circle ? 'circle' : 'square'"
    :checkmark="control.checkmark"
    :disabled="control.valueSpan === undefined"
    :aria-label="control.name"
    @change="toggle"
  />

  <SheetNumberInput
    v-else-if="control.kind === 'number'"
    class="inline-control inline-control--number"
    :value="control.value"
    :range="control.range"
    :buttons="control.buttons"
    :label="control.name"
    @change="emit('change', control.valueSpan, $event)"
  />

  <ListboxSelect
    v-else
    class="inline-control inline-control--select inline-control__select"
    variant="sheet"
    :model-value="control.value"
    :options="choices"
    :aria-label="control.name"
    @update:model-value="choose"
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
.inline-control--select {
  height: 1.25em;
  line-height: 1;
}

.inline-control--select {
  @include sheet-control-frame;

  &:has(:focus-visible) {
    @include focus-ring(1px);
  }
}

.inline-control__select {
  --listbox-select-padding: 0 0.3em;
  --listbox-select-align: center;
  --listbox-select-focus-ring: none;
  min-width: 1.5em;
}
</style>
