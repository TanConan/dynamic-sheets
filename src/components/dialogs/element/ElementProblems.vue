<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { scriptErrorKey } from "@/script";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  elementId: string;
}>();

const { t } = useI18n();
const script = useScriptStore();
const errorMessage = useScriptErrorMessage();

const errors = computed(() => script.errorsOf(props.elementId));
</script>

<template>
  <section v-if="errors.length > 0" class="element-problems" role="status">
    <h3 class="element-problems__title">{{ t("sheet.problems", errors.length) }}</h3>
    <ul class="element-problems__list">
      <li v-for="error in errors" :key="scriptErrorKey(error)">{{ errorMessage(error) }}</li>
    </ul>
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

.element-problems__title {
  margin-bottom: var(--space-2xs);
  color: var(--color-danger);
  font-size: inherit;
  font-weight: var(--font-weight-semibold);
}

.element-problems__list {
  padding-left: var(--space-md);
  list-style: disc;
}
</style>
