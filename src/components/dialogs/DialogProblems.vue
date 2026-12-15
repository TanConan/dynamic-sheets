<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import ProblemList from "@/components/sheet/ProblemList.vue";
import IconButton from "@/components/ui/IconButton.vue";
import type { ScriptError } from "@/script";
import IconLocate from "~icons/lucide/locate";

defineProps<{
  errors: readonly ScriptError[];
  describe?: (error: ScriptError) => string;
  canLocate: (index: number) => boolean;
}>();

const emit = defineEmits<{
  locate: [index: number];
}>();

const { t } = useI18n();
</script>

<template>
  <section v-if="errors.length > 0" class="dialog-problems" role="status">
    <ProblemList :errors="errors" :describe="describe" heading>
      <template #action="{ index }">
        <IconButton
          v-if="canLocate(index)"
          class="dialog-problems__locate"
          :icon="IconLocate"
          :label="t('dialogProblems.locate')"
          size="sm"
          @click="emit('locate', index)"
        />
      </template>
    </ProblemList>
  </section>
</template>

<style lang="scss" scoped>
// The problems of what a dialog edits, at its top (above the tabs of a dialog with tabs). A problem with a place has a
// locate button that shows it: the field (in its tab) or the code it is in.
.dialog-problems {
  padding: var(--space-sm) var(--space-md);
  border: 1px solid color-mix(in oklch, var(--color-danger) 40%, transparent);
  border-radius: var(--radius-md);
  background: var(--color-danger-subtle);
  font-size: var(--font-size-sm);
}

.dialog-problems__locate {
  vertical-align: middle;
}
</style>
