<script lang="ts" setup>
import { computed } from "vue";

import DialogProblems from "@/components/dialogs/DialogProblems.vue";
import type { ElementField } from "@/model/elements";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  elementId: string;
}>();

const emit = defineEmits<{
  locate: [field: ElementField];
}>();

const script = useScriptStore();

const problems = computed(() => script.problemsOf(props.elementId));
const errors = computed(() => problems.value.map(({ error }) => error));

function fieldAt(index: number) {
  return problems.value[index]?.field;
}

function locate(index: number) {
  const field = fieldAt(index);
  if (field !== undefined) {
    emit("locate", field);
  }
}
</script>

<template>
  <DialogProblems :errors="errors" :can-locate="(index) => fieldAt(index) !== undefined" @locate="locate" />
</template>
