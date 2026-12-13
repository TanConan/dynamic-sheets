<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ResourceRow from "@/components/dialogs/resources/ResourceRow.vue";
import HighlightedText from "@/components/ui/HighlightedText.vue";
import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import type { SheetGroup } from "@/model/sheet-groups";
import type { ScriptError, Span } from "@/script";
import type { Use } from "@/stores/script-store";
import IconCircleAlert from "~icons/lucide/circle-alert";
import IconGroup from "~icons/lucide/group";

const props = defineProps<{
  group: SheetGroup;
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
const errorMessage = useScriptErrorMessage();

const problem = computed(() => props.errors.map(errorMessage).join(" · "));
</script>

<template>
  <ResourceRow v-model:expanded="expanded" :name="group.key" :uses="uses" :open-label="t('groupsTab.edit', { key: group.key })" @open="emit('open')">
    <IconGroup class="group-row__icon" aria-hidden="true" />
    <span class="group-row__name">
      <HighlightedText class="group-row__key" :title="group.key" :text="group.key" :highlights="highlights" />
      <span v-if="problem !== ''" class="group-row__problem" :title="problem">
        <IconCircleAlert class="group-row__problem-icon" aria-hidden="true" />
        <span class="group-row__problem-text">{{ problem }}</span>
      </span>
      <code v-else-if="group.visibleWhen.trim() !== ''" class="group-row__condition" :title="group.visibleWhen">{{ group.visibleWhen }}</code>
      <span v-else class="group-row__details">{{ t("groupsTab.alwaysVisible") }}</span>
    </span>
    <template v-if="$slots.actions" #actions>
      <slot name="actions" />
    </template>
  </ResourceRow>
</template>

<style lang="scss" scoped>
// One named group: its key and its condition (or the problem of its condition). A press anywhere on the row opens it;
// the uses toggle counts its elements.
.group-row__icon {
  @include icon-size(var(--icon-size-md));
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.group-row__name {
  @include flex(row, flex-start, baseline, var(--space-sm));
  flex: 1;
  min-width: 0;
}

.group-row__key {
  @include truncate;
  flex-shrink: 0;
  max-width: 100%;
  font-family: var(--font-family-mono);
}

.group-row__condition,
.group-row__details,
.group-row__problem-text {
  @include truncate;
  min-width: 0;
}

.group-row__condition,
.group-row__details,
.group-row__problem {
  min-width: 0;
  font-size: var(--font-size-xs);
}

.group-row__condition,
.group-row__details {
  color: var(--color-text-muted);
}

.group-row__condition {
  font-family: var(--font-family-mono);
}

.group-row__problem {
  @include flex(row, flex-start, center, var(--space-2xs));
  align-self: center;
  color: var(--color-danger);
}

.group-row__problem-icon {
  @include icon-size(0.75rem);
  flex-shrink: 0;
}
</style>
