<script lang="ts" setup>
import { computed, nextTick, ref, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import IconButton from "@/components/ui/IconButton.vue";
import { useReorderDrag } from "@/composables/use-reorder-drag";
import IconArrowDown from "~icons/lucide/arrow-down";
import IconArrowUp from "~icons/lucide/arrow-up";
import IconGripVertical from "~icons/lucide/grip-vertical";

const props = defineProps<{
  index: number;
  count: number;
  label: string;
}>();

const emit = defineEmits<{
  move: [to: number];
}>();

const { t } = useI18n();
const root = useTemplateRef("root");
const gripButton = useTemplateRef("gripButton");
const grip = computed(() => (gripButton.value?.$el as HTMLElement | undefined) ?? null);
const announcement = ref("");

const isFirst = computed(() => props.index === 0);
const isLast = computed(() => props.index === props.count - 1);

async function moveTo(to: number) {
  if (to < 0 || to >= props.count || to === props.index) {
    return;
  }
  const focused = root.value?.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
  emit("move", to);
  announcement.value = t("reorderHandle.moved", { position: to + 1, count: props.count });
  await nextTick();
  if (focused === null) {
    return;
  }
  const buttons = [...(root.value?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  (focused instanceof HTMLButtonElement && focused.disabled ? buttons.find((button) => !button.disabled) : focused)?.focus();
}

function handleKeydown(event: KeyboardEvent) {
  const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
  if (step !== 0) {
    event.preventDefault();
    void moveTo(props.index + step);
  }
}

useReorderDrag(grip, (to) => void moveTo(to));
</script>

<template>
  <span ref="root" class="reorder-handle">
    <span class="reorder-handle__buttons">
      <IconButton :icon="IconArrowUp" :label="t('common.moveUp')" size="sm" :disabled="isFirst" @click="moveTo(index - 1)" />
      <IconButton :icon="IconArrowDown" :label="t('common.moveDown')" size="sm" :disabled="isLast" @click="moveTo(index + 1)" />
    </span>
    <span class="reorder-handle__drag">
      <IconButton
        ref="gripButton"
        :icon="IconGripVertical"
        :label="t('reorderHandle.label', { item: label })"
        size="sm"
        aria-keyshortcuts="ArrowUp ArrowDown"
        @keydown="handleKeydown"
      />
    </span>
    <span class="reorder-handle__status" role="status">{{ announcement }}</span>
  </span>
</template>

<style lang="scss" scoped>
// Move up and Move down buttons for a mouse or trackpad; with a coarse primary pointer (phones, tablets without a
// trackpad) a drag handle instead, which also moves its item with the arrow keys. The item it sits in is marked with
// `data-reorder-item` by the list (its siblings with the marker are the other items); see `use-reorder-drag.ts`.
.reorder-handle {
  @include flex(row, flex-end, center);
  flex-shrink: 0;
}

.reorder-handle__buttons {
  display: flex;
}

// The handle takes no pan gestures, so a drag on it never scrolls the list.
.reorder-handle__drag {
  display: none;
  touch-action: none;
}

@media (pointer: coarse) {
  .reorder-handle__buttons {
    display: none;
  }

  .reorder-handle__drag {
    display: flex;
  }
}

.reorder-handle__status {
  @include visually-hidden;
}
</style>
