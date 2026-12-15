<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ResourceProblem from "@/components/dialogs/resources/ResourceProblem.vue";
import ResourceRow from "@/components/dialogs/resources/ResourceRow.vue";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import { useFunctionErrorMessage } from "@/composables/use-script-error-message";
import type { SheetFunction } from "@/model/sheet-functions";
import type { ScriptError, Span } from "@/script";
import type { Use } from "@/stores/script-store";
import IconSquareFunction from "~icons/lucide/square-function";

const props = defineProps<{
  sheetFunction: SheetFunction;
  highlights: readonly Span[];
  uses: readonly Use[];
  errors: readonly ScriptError[];
}>();

const expanded = defineModel<boolean>("expanded", { required: true });

const emit = defineEmits<{
  open: [];
}>();

defineSlots<{
  actions?(): unknown;
}>();

const { t } = useI18n();
const functionErrorMessage = useFunctionErrorMessage();

const parameters = computed(() => props.sheetFunction.params.map((param) => (param.ref ? `ref ${param.name}` : param.name)).join(", "));
const problem = computed(() =>
  props.errors.length === 0 ? undefined : props.errors.map((error) => functionErrorMessage(props.sheetFunction.body, error)).join(" · "),
);
</script>

<template>
  <ResourceRow
    v-model:expanded="expanded"
    :name="sheetFunction.name"
    :uses="uses"
    :open-label="t('functionsTab.edit', { name: sheetFunction.name })"
    @open="emit('open')"
  >
    <IconSquareFunction class="function-row__icon" aria-hidden="true" />
    <span class="function-row__text">
      <span class="function-row__signature">
        <HighlightedText class="function-row__name" :title="sheetFunction.name" :text="sheetFunction.name" :highlights="highlights" />
        <span class="function-row__parameters">({{ parameters }})</span>
        <ResourceProblem v-if="problem !== undefined" :message="problem" />
      </span>
      <span v-if="sheetFunction.description !== ''" class="function-row__description">{{ sheetFunction.description }}</span>
    </span>
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </ResourceRow>
</template>

<style lang="scss" scoped>
// One function: its name with the parameters, its problems (if any) and its description. A press on the row opens it.
.function-row__icon {
  @include icon-size(var(--icon-size-md));
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.function-row__text {
  @include flex(column, flex-start, stretch);
  flex: 1;
  min-width: 0;
}

.function-row__signature {
  @include flex(row, flex-start, baseline, var(--space-sm));
  min-width: 0;
}

.function-row__name {
  @include truncate;
  flex-shrink: 0;
  max-width: 100%;
  font-family: var(--font-family-mono);
}

.function-row__parameters {
  @include truncate;
  min-width: 0;
  color: var(--color-text-muted);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-xs);
}

.function-row__description {
  @include truncate;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
