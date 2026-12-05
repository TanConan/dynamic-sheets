<script lang="ts" setup generic="Item extends TreeItem">
import { computed, ref, useId } from "vue";

import DisclosureButton from "@/components/ui/DisclosureButton.vue";
import type { TreeItem } from "@/components/ui/types";

const props = defineProps<{
  items: readonly Item[];
  toggleLabel: (item: Item) => string;
  depth?: number;
}>();

defineSlots<{
  item(props: { item: Item; depth: number }): unknown;
}>();

const id = useId();
const expanded = ref(new Set<string>());
const expandable = computed(() => props.items.some((item) => childrenOf(item).length > 0));

function isExpanded(item: Item) {
  return expanded.value.has(item.id);
}

function setExpanded(item: Item, open: boolean) {
  const next = new Set(expanded.value);
  if (open) {
    next.add(item.id);
  } else {
    next.delete(item.id);
  }
  expanded.value = next;
}

function childrenOf(item: Item) {
  return (item.children ?? []) as readonly Item[];
}

function childrenId(item: Item) {
  return `${id}-${item.id}`;
}
</script>

<template>
  <ul class="tree-list">
    <li v-for="item in items" :key="item.id" class="tree-list__item">
      <div class="tree-list__row">
        <DisclosureButton
          v-if="childrenOf(item).length > 0"
          :expanded="isExpanded(item)"
          :label="toggleLabel(item)"
          :controls="childrenId(item)"
          @update:expanded="setExpanded(item, $event)"
        />
        <span v-else-if="expandable" class="tree-list__spacer" />
        <slot name="item" :item="item" :depth="depth ?? 0" />
      </div>
      <TreeList
        v-if="isExpanded(item)"
        :id="childrenId(item)"
        class="tree-list--nested"
        :items="childrenOf(item)"
        :toggle-label="toggleLabel"
        :depth="(depth ?? 0) + 1"
      >
        <template #item="slotProps">
          <slot name="item" v-bind="slotProps" />
        </template>
      </TreeList>
    </li>
  </ul>
</template>

<style lang="scss" scoped>
// Nested levels are indented by the width of a toggle and marked with a guide line, so every level lines up.
.tree-list {
  @include flex(column, flex-start, stretch);
  min-width: 0;

  &--nested {
    margin-inline-start: calc(var(--control-height-sm) / 2);
    padding-inline-start: calc(var(--control-height-sm) / 2);
    border-inline-start: 1px solid var(--color-border);
  }
}

.tree-list__row {
  @include flex(row, flex-start, center, var(--space-2xs));
  min-width: 0;
  min-height: var(--control-height);
}

.tree-list__spacer {
  flex-shrink: 0;
  width: var(--control-height-sm);
}
</style>
