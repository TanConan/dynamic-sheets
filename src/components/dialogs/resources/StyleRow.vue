<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ResourceMark from "@/components/dialogs/resources/ResourceMark.vue";
import ResourceProblem from "@/components/dialogs/resources/ResourceProblem.vue";
import ResourceRow from "@/components/dialogs/resources/ResourceRow.vue";
import StylePreview from "@/components/dialogs/resources/StylePreview.vue";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import { useScriptErrorsMessage } from "@/composables/use-script-error-message";
import { isBuiltInStyleKey, type SheetStyle } from "@/model/sheet-styles";
import type { ScriptError, Span } from "@/script";
import type { Use } from "@/stores/script-store";

const props = defineProps<{
  sheetStyle: SheetStyle;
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
const errorsMessage = useScriptErrorsMessage();

const problem = computed(() => (props.errors.length === 0 ? undefined : errorsMessage(props.errors)));
</script>

<template>
  <ResourceRow v-model:expanded="expanded" :name="sheetStyle.key" :uses="uses" :open-label="t('stylesTab.edit', { key: sheetStyle.key })" @open="emit('open')">
    <StylePreview :content="{ style: sheetStyle.style }" :title="sheetStyle.key" />
    <span class="style-row__text">
      <ResourceMark v-if="isBuiltInStyleKey(sheetStyle.key)" class="style-row__mark" :label="t('stylesTab.builtIn')" />
      <HighlightedText class="style-row__key" :title="sheetStyle.key" :text="sheetStyle.key" :highlights="highlights" />
      <ResourceProblem v-if="problem !== undefined" :message="problem" />
      <code v-else class="style-row__source">{{ sheetStyle.style }}</code>
    </span>
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </ResourceRow>
</template>

<style lang="scss" scoped>
// One named style: its sample, key and expression – or its problem instead of the expression. A press on the row
// edits it.
.style-row__text {
  @include flex(row, flex-start, baseline, var(--space-sm));
  flex: 1;
  min-width: 0;
}

.style-row__mark {
  align-self: center;
}

.style-row__key {
  @include truncate;
  flex-shrink: 0;
  max-width: 100%;
  font-family: var(--font-family-mono);
}

.style-row__source {
  @include truncate;
  min-width: 0;
  color: var(--color-text-muted);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-xs);
}
</style>
