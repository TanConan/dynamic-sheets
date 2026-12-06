<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ProblemList from "@/components/sheet/ProblemList.vue";
import IconButton from "@/components/ui/IconButton.vue";
import type { ElementField } from "@/model/elements";
import { scriptErrorKey, type ScriptError } from "@/script";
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

const errors = computed(() => script.errorsOf(props.elementId));
const fields = computed(() => script.errorFieldsOf(props.elementId));

function fieldOf(error: ScriptError) {
  return fields.value.get(scriptErrorKey(error));
}
</script>

<template>
  <section v-if="errors.length > 0" class="element-problems" role="status">
    <ProblemList :errors="errors" heading>
      <template #action="{ error }">
        <IconButton
          v-if="fieldOf(error) !== undefined"
          class="element-problems__locate"
          :icon="IconLocate"
          :label="t('elementDialog.showProblem')"
          size="sm"
          @click="emit('locate', fieldOf(error) as ElementField)"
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
