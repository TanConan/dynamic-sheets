<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ProblemList from "@/components/sheet/ProblemList.vue";
import IconButton from "@/components/ui/IconButton.vue";
import type { ElementField } from "@/model/elements";
import { useScriptStore } from "@/stores/script-store";
import IconLocate from "~icons/lucide/locate";

const props = defineProps<{
  elementId: string;
}>();

const emit = defineEmits<{
  locate: [field: ElementField];
}>();

const { t } = useI18n();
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
  <section v-if="errors.length > 0" class="element-problems" role="status">
    <ProblemList :errors="errors" heading>
      <template #action="{ index }">
        <IconButton
          v-if="fieldAt(index) !== undefined"
          class="element-problems__locate"
          :icon="IconLocate"
          :label="t('elementDialog.showProblem')"
          size="sm"
          @click="locate(index)"
        />
      </template>
    </ProblemList>
  </section>
</template>

<style lang="scss" scoped>
// The problems of the element, above the tabs of the dialog. A problem of a field has a locate button that shows the
// field (in its tab).
.element-problems {
  padding: var(--space-sm) var(--space-md);
  border: 1px solid color-mix(in oklch, var(--color-danger) 40%, transparent);
  border-radius: var(--radius-md);
  background: var(--color-danger-subtle);
  font-size: var(--font-size-sm);
}

.element-problems__locate {
  vertical-align: middle;
}
</style>
