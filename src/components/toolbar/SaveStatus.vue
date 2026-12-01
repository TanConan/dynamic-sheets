<script lang="ts" setup>
import { computed, type Component } from "vue";
import { useI18n } from "vue-i18n";

import { usePersistenceStore, type SaveStatus } from "@/stores/persistence-store";
import IconCheck from "~icons/lucide/check";
import IconCircleDashed from "~icons/lucide/circle-dashed";
import IconCircleDot from "~icons/lucide/circle-dot";
import IconLoader from "~icons/lucide/loader-circle";
import IconTriangleAlert from "~icons/lucide/triangle-alert";

const { t } = useI18n();
const persistence = usePersistenceStore();

const ICONS: Record<SaveStatus, Component> = {
  draft: IconCircleDashed,
  saved: IconCheck,
  unsaved: IconCircleDot,
  saving: IconLoader,
  error: IconTriangleAlert,
};

const text = computed(() => t(`saveStatus.${persistence.status}`));
const canSave = computed(() => persistence.status === "draft" || persistence.status === "unsaved" || persistence.status === "error");
const label = computed(() => (canSave.value ? t("saveStatus.saveNow", { status: text.value }) : text.value));
</script>

<template>
  <button
    type="button"
    class="save-status"
    :class="`save-status--${persistence.status}`"
    :aria-label="label"
    :title="label"
    :aria-disabled="!canSave"
    @click="canSave && persistence.save()"
  >
    <component :is="ICONS[persistence.status]" class="save-status__icon" aria-hidden="true" />
    <span class="save-status__text" aria-hidden="true">{{ text }}</span>
  </button>
</template>

<style lang="scss" scoped>
// The status next to the sheet name. On phones only the icon is shown; while there is something to save, a click saves.
.save-status {
  @include flex(row, flex-start, center, var(--space-2xs));
  flex-shrink: 0;
  min-height: var(--control-height-sm);
  padding: 0 var(--space-xs);
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  white-space: nowrap;

  &:not([aria-disabled="true"]):hover {
    background: var(--color-surface-hover);
    color: var(--color-text);
  }

  &[aria-disabled="true"] {
    cursor: default;
  }

  &--error {
    color: var(--color-danger);
  }
}

.save-status__icon {
  @include icon-size(var(--icon-size-sm));
  flex-shrink: 0;
}

.save-status--saving .save-status__icon {
  animation: save-status-spin 1s linear infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
}

.save-status__text {
  display: none;

  @include respond-to(xs) {
    display: inline;
  }
}

@keyframes save-status-spin {
  to {
    rotate: 1turn;
  }
}
</style>
