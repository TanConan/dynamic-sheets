<script lang="ts" setup generic="Value extends string">
import { useId, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import type { ChoiceOption } from "@/components/ui/types";

const props = defineProps<{
  label: string;
  tabs: readonly ChoiceOption<Value>[];
}>();

const model = defineModel<Value>({ required: true });

const { t } = useI18n();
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
        <span v-if="tab.tone === 'danger'" class="app-tabs__problem" role="img" :aria-label="t('appTabs.hasProblems')" />
      </button>
    </div>
    <section :id="panelId" class="app-tabs__panel" role="tabpanel" :aria-labelledby="tabId(model)">
      <slot :tab="model" />
    </section>
  </div>
</template>

<style lang="scss" scoped>
// The tab bar sticks to the top of the scrolling container, so the tabs never scroll away. Its height is exposed as
// `--app-tabs-height`, so sticky content of a panel (table headers) can stick right below it.
// `--app-tabs-inset` (default 0) indents the tabs and the panel from the sides. The bar itself spans the full width:
// when the tabs do not fit, they scroll sideways and are cut off at its edge, and the last one keeps the inset at the
// end of the scrolled bar.
.app-tabs {
  --app-tabs-height: calc(var(--control-height) + 1px);
  --app-tabs-inset: 0px;

  @include flex(column, flex-start, stretch, var(--space-md));
}

// The bottom line is an inset shadow, so the underline of the selected tab covers it without reaching out of the bar
// (that would make the bar scrollable up and down). The bar only scrolls sideways, and only when the tabs do not fit.
.app-tabs__list {
  @include flex(row, flex-start, stretch, var(--space-2xs));
  position: sticky;
  z-index: 2;
  top: 0;
  height: var(--app-tabs-height);
  padding-inline: var(--app-tabs-inset);
  overflow: auto hidden;
  scroll-padding-inline: var(--app-tabs-inset);
  background: var(--color-surface);
  box-shadow: inset 0 -1px 0 var(--color-border);
  scrollbar-width: none;
}

.app-tabs__tab {
  @include flex(row, center, center, var(--space-xs));
  flex-shrink: 0;
  padding: 0 var(--space-sm);
  border-bottom: 2px solid transparent;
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

.app-tabs__panel {
  padding-inline: var(--app-tabs-inset);
}

// A tab whose content has problems (`tone: "danger"`) shows a small dot after its label.
.app-tabs__problem {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--color-danger);
}

.app-tabs__icon {
  @include icon-size(var(--icon-size-sm));
}
</style>
