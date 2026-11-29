<script lang="ts" setup>
import { computed } from "vue";

import ProblemList from "@/components/sheet/ProblemList.vue";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  elementId: string;
}>();

const script = useScriptStore();

const errors = computed(() => script.errorsOf(props.elementId));
</script>

<template>
  <section v-if="errors.length > 0" class="element-problems" role="status">
    <ProblemList :errors="errors" heading />
  </section>
</template>

<style lang="scss" scoped>
.element-problems {
  padding: var(--space-sm) var(--space-md);
  border: 1px solid color-mix(in oklch, var(--color-danger) 40%, transparent);
  border-radius: var(--radius-md);
  background: var(--color-danger-subtle);
  font-size: var(--font-size-sm);
}
</style>
