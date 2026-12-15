<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { ScriptError } from "@/script";

defineProps<{
  errors: readonly ScriptError[];
  heading?: boolean;
}>();

defineSlots<{
  action?(props: { error: ScriptError; index: number }): unknown;
}>();

const { t } = useI18n();
const errorMessage = useScriptErrorMessage();
</script>

<template>
  <div class="problem-list">
    <component :is="heading ? 'h3' : 'p'" class="problem-list__title">{{ t("sheet.problems", errors.length) }}</component>
    <ul class="problem-list__items">
      <li v-for="(error, index) in errors" :key="index">
        {{ errorMessage(error) }}
        <slot name="action" :error="error" :index="index" />
      </li>
    </ul>
  </div>
</template>

<style lang="scss" scoped>
// The problems of an element: a count as title and one message per problem. Used in the sheet and in dialogs.
.problem-list__title {
  margin-bottom: var(--space-2xs);
  color: var(--color-danger);
  font-size: inherit;
  font-weight: var(--font-weight-semibold);
}

.problem-list__items {
  @include flex(column, flex-start, stretch, var(--space-2xs));
  padding-left: var(--space-md);
  list-style: disc;
}
</style>
