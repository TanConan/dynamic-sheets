<script lang="ts" setup>
import { useId } from "vue";

import UsesToggle from "@/components/dialogs/resources/UsesToggle.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import type { Use } from "@/stores/script-store";

defineProps<{
  name: string;
  uses: readonly Use[];
  openLabel?: string;
}>();

const expanded = defineModel<boolean>("expanded", { required: true });

const emit = defineEmits<{
  open: [];
}>();

defineSlots<{
  default(): unknown;
  actions?(): unknown;
}>();

const usesId = useId();
</script>

<template>
  <li class="resource-row">
    <span class="resource-row__main">
      <slot />
      <button v-if="openLabel" type="button" class="resource-row__open" :aria-label="openLabel" @click="emit('open')" />
      <UsesToggle v-model:expanded="expanded" :name="name" :count="uses.length" :controls="usesId" />
      <span v-if="$slots.actions" class="resource-row__actions">
        <slot name="actions" />
      </span>
    </span>
    <UsesTree v-if="expanded" :id="usesId" class="resource-row__uses" :uses="uses" />
  </li>
</template>

<style lang="scss" scoped>
// One resource of a Resources tab: its content (default slot), the uses toggle and actions. A press anywhere on the row
// opens it (`open`); the uses toggle and the actions sit above that button. A read-only resource (no `openLabel`) has no
// such button. The uses unfold below the row.
.resource-row {
  border-bottom: 1px solid var(--color-border);
}

.resource-row__main {
  @include flex(row, flex-start, center, var(--space-sm));
  position: relative;
  min-height: var(--control-height);
  padding: var(--space-2xs) var(--space-xs);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-sm);

  &:has(.resource-row__open):hover {
    background: var(--color-surface-hover);
  }
}

.resource-row__open {
  @include stretched-button;
}

.resource-row__actions {
  position: relative;
  z-index: 1;
}

.resource-row__uses {
  contain: inline-size;
  padding: var(--space-xs);
  background: var(--color-background);
}
</style>
