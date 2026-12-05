<script lang="ts" setup generic="Value extends string">
import { useId, useTemplateRef } from "vue";

import type { ChoiceOption } from "@/components/ui/types";

const props = defineProps<{
  label: string;
  tabs: readonly ChoiceOption<Value>[];
}>();

const model = defineModel<Value>({ required: true });

const id = useId();
const list = useTemplateRef("list");

const tabId = (value: Value) => `${id}-tab-${value}`;
const panelId = `${id}-panel`;

const KEY_STEPS: Record<string, (index: number, count: number) => number> = {
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  ArrowRight: (index, count) => (index + 1) % count,
  Home: () => 0,
  End: (_index, count) => count - 1,
};

function handleKeydown(event: KeyboardEvent) {
  const step = KEY_STEPS[event.key];
  const index = props.tabs.findIndex((tab) => tab.value === model.value);
  const next = step === undefined ? undefined : props.tabs[step(index, props.tabs.length)];
  if (next === undefined) {
    return;
  }
  event.preventDefault();
  model.value = next.value;
  list.value?.querySelector<HTMLElement>(`#${CSS.escape(tabId(next.value))}`)?.focus();
}
</script>

<template>
  <div class="app-tabs">
    <div ref="list" class="app-tabs__list" role="tablist" :aria-label="label" @keydown="handleKeydown">
      <button
        v-for="tab in tabs"
        :id="tabId(tab.value)"
        :key="tab.value"
        type="button"
        role="tab"
        class="app-tabs__tab"
        :aria-selected="tab.value === model"
        :aria-controls="panelId"
        :tabindex="tab.value === model ? 0 : -1"
        @click="model = tab.value"
      >
        <component :is="tab.icon" v-if="tab.icon" class="app-tabs__icon" aria-hidden="true" />
        {{ tab.label }}
      </button>
    </div>
    <section :id="panelId" class="app-tabs__panel" role="tabpanel" :aria-labelledby="tabId(model)">
      <slot :tab="model" />
    </section>
  </div>
</template>

<style lang="scss" scoped>
// The tab bar sticks to the top of the scrolling container (at `--sticky-top`, see AppDialog), so the tabs never
// scroll away. Its height is exposed as `--app-tabs-height`, so sticky content of a panel (table headers) can stick
// right below it.
.app-tabs {
  --app-tabs-height: calc(var(--control-height) + 1px);

  @include flex(column, flex-start, stretch, var(--space-md));
}

// The tabs scroll sideways when there are more than fit; the selected one is underlined.
.app-tabs__list {
  @include flex(row, flex-start, stretch, var(--space-2xs));
  position: sticky;
  z-index: 2;
  top: var(--sticky-top, 0px);
  height: var(--app-tabs-height);
  overflow-x: auto;
  background: var(--color-surface);
  scrollbar-width: none;
  border-bottom: 1px solid var(--color-border);
}

.app-tabs__tab {
  @include flex(row, center, center, var(--space-xs));
  flex-shrink: 0;
  min-height: var(--control-height);
  padding: 0 var(--space-sm);
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
  transition:
    color var(--duration-fast) var(--easing-standard),
    border-color var(--duration-fast) var(--easing-standard);

  &:hover {
    color: var(--color-text);
  }

  &[aria-selected="true"] {
    border-bottom-color: var(--color-primary);
    color: var(--color-text);
  }

  &:focus-visible {
    @include focus-ring(-2px);
  }
}

.app-tabs__icon {
  @include icon-size(var(--icon-size-sm));
}
</style>
