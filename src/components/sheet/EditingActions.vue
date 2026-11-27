<script lang="ts" setup>
import { computed, nextTick, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import { controlId } from "@/components/sheet/sheet-ids";
import AppButton from "@/components/ui/AppButton.vue";
import { useEditorStore } from "@/stores/editor-store";
import IconCheck from "~icons/lucide/check";
import IconX from "~icons/lucide/x";

const { t } = useI18n();
const editor = useEditorStore();

const bar = useTemplateRef("bar");
const elementId = computed(() => (editor.mode === "fill" ? editor.activeEditingId : null));

watch(
  bar,
  (element) => {
    if (element !== null && !element.matches(":popover-open")) {
      element.showPopover();
    }
  },
  { flush: "post" },
);

async function save(id: string) {
  editor.saveEditing(id);
  await focusElement(id);
}

async function discard(id: string) {
  editor.discardEditing(id);
  await focusElement(id);
}

async function focusElement(id: string) {
  await nextTick();
  document.getElementById(controlId(id))?.focus({ preventScroll: true });
}
</script>

<template>
  <div v-if="elementId" ref="bar" popover="manual" class="editing-actions" data-editing-actions role="toolbar" :aria-label="t('sheet.editingActions')">
    <AppButton :icon="IconX" @click="discard(elementId)">{{ t("common.discard") }}</AppButton>
    <AppButton variant="primary" :icon="IconCheck" :disabled="!editor.isDirty(elementId)" @click="save(elementId)">{{ t("common.save") }}</AppButton>
  </div>
</template>

<style lang="scss" scoped>
// Fixed at the bottom center of the screen, independent of zoom and scrolling.
.editing-actions {
  position: fixed;
  inset: auto 0 calc(var(--space-md) + env(safe-area-inset-bottom));
  flex-direction: row;
  align-items: center;
  gap: var(--space-xs);
  width: max-content;
  margin: 0 auto;
  padding: var(--space-2xs);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-lg);
  transition:
    translate var(--duration-base) var(--easing-standard),
    opacity var(--duration-base) var(--easing-standard);

  // Only while open: an author `display` would otherwise override the hidden state of a closed popover.
  &:popover-open {
    display: flex;

    @starting-style {
      translate: 0 1rem;
      opacity: 0;
    }
  }
}
</style>
