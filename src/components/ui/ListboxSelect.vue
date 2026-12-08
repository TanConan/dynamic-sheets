<script lang="ts" setup generic="Value extends string">
import { computed, ref, shallowRef, useId, useTemplateRef, type Component } from "vue";

import type { FloatingAnchor } from "@/components/ui/floating-position";
import FloatingListbox from "@/components/ui/FloatingListbox.vue";
import { hasCommandModifier } from "@/components/ui/shortcut-keys";
import { useForwardedAttrs } from "@/composables/use-forwarded-attrs";
import { useTap } from "@/composables/use-tap";
import { clamp } from "@/model/clamp";
import IconCheck from "~icons/lucide/check";
import IconChevronDown from "~icons/lucide/chevron-down";

export interface ListboxOption<Value extends string = string> {
  value: Value;
  label: string;
  icon?: Component;
}

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    options: readonly ListboxOption<Value>[];
    variant?: "field" | "sheet";
    chevron?: boolean;
    disabled?: boolean;
  }>(),
  { variant: "field", chevron: true, disabled: false },
);

const model = defineModel<Value>({ required: true });

defineSlots<{
  label?: (props: { option: ListboxOption<Value> }) => unknown;
}>();

const { attrs, rootClass, rootStyle, controlAttrs } = useForwardedAttrs();
const listId = useId();
const root = useTemplateRef("root");

const open = ref(false);
const activeIndex = ref(-1);
const anchor = shallowRef<FloatingAnchor>();

const PAGE_STEP = 10;
const TYPEAHEAD_RESET = 600;

const items = computed(() => props.options.map((option, index) => ({ ...option, id: `${listId}-${index}` })));
const selectedIndex = computed(() => props.options.findIndex((option) => option.value === model.value));
const selected = computed(() => props.options[selectedIndex.value]);
const activeId = computed(() => (open.value ? items.value[activeIndex.value]?.id : undefined));
const label = computed(() => (typeof attrs["aria-label"] === "string" ? attrs["aria-label"] : ""));

function show(index = Math.max(selectedIndex.value, 0)) {
  const box = root.value?.getBoundingClientRect();
  if (props.disabled || props.options.length === 0 || box === undefined) {
    return;
  }
  activeIndex.value = index;
  anchor.value = { left: box.left, top: box.top, bottom: box.bottom, width: box.width };
  open.value = true;
}

function hide() {
  open.value = false;
  anchor.value = undefined;
}

function toggle() {
  if (open.value) {
    hide();
  } else {
    show();
  }
}

function choose(index: number) {
  const option = props.options[index];
  hide();
  if (option !== undefined && option.value !== model.value) {
    model.value = option.value;
  }
}

function moveActive(index: number) {
  activeIndex.value = clamp(index, 0, props.options.length - 1);
}

let typed = "";
let typedAt = 0;

function matchTyped(key: string) {
  const now = performance.now();
  typed = now - typedAt > TYPEAHEAD_RESET ? key : typed + key;
  typedAt = now;
  const start = open.value ? activeIndex.value : selectedIndex.value;
  const count = props.options.length;
  const search = typed.length === 1 ? 1 : 0;
  for (let offset = search; offset < count + search; offset++) {
    const index = (start + offset + count) % count;
    if (props.options[index]?.label.toLowerCase().startsWith(typed.toLowerCase())) {
      return index;
    }
  }
  return undefined;
}

function handleKeydown(event: KeyboardEvent) {
  if (hasCommandModifier(event)) {
    return;
  }
  const key = event.key;
  if (!open.value) {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(key)) {
      event.preventDefault();
      show();
    } else if (key.length === 1 && !event.altKey) {
      const match = matchTyped(key);
      if (match !== undefined) {
        event.preventDefault();
        choose(match);
      }
    }
    return;
  }

  const moves: Record<string, () => number> = {
    ArrowDown: () => activeIndex.value + 1,
    ArrowUp: () => activeIndex.value - 1,
    Home: () => 0,
    End: () => props.options.length - 1,
    PageDown: () => activeIndex.value + PAGE_STEP,
    PageUp: () => activeIndex.value - PAGE_STEP,
  };
  const move = moves[key];
  if (move !== undefined) {
    event.preventDefault();
    moveActive(move());
  } else if (key === "Enter" || key === " ") {
    event.preventDefault();
    choose(activeIndex.value);
  } else if (key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    hide();
  } else if (key === "Tab") {
    hide();
  } else if (key.length === 1 && !event.altKey) {
    const match = matchTyped(key);
    if (match !== undefined) {
      event.preventDefault();
      moveActive(match);
    }
  }
}

function hideWhenFocusLeaves(event: FocusEvent) {
  if (!(event.relatedTarget instanceof Node && root.value?.contains(event.relatedTarget))) {
    hide();
  }
}

useTap(
  () => (open.value ? document : null),
  (event, pressTarget) => {
    const inside = (target: EventTarget | null) => target instanceof Node && root.value?.contains(target) === true;
    if (!inside(pressTarget) && !inside(event.target)) {
      hide();
    }
  },
);
</script>

<template>
  <span
    ref="root"
    class="listbox-select"
    :class="[`listbox-select--${variant}`, rootClass, { 'listbox-select--disabled': disabled }]"
    :style="rootStyle"
    @focusout="hideWhenFocusLeaves"
  >
    <button
      v-bind="controlAttrs"
      type="button"
      class="listbox-select__trigger"
      role="combobox"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="activeId"
      :disabled="disabled"
      @click="toggle"
      @keydown="handleKeydown"
    >
      <component :is="selected.icon" v-if="selected?.icon" class="listbox-select__icon" aria-hidden="true" />
      <span class="listbox-select__value">
        <span v-if="selected" class="listbox-select__label">
          <slot name="label" :option="selected">{{ selected.label }}</slot>
        </span>
      </span>
      <IconChevronDown v-if="chevron" class="listbox-select__chevron" aria-hidden="true" />
    </button>
    <FloatingListbox
      :id="listId"
      class="listbox-select__list"
      :size="variant === 'field' ? 'md' : 'lg'"
      :items="open ? items : []"
      :active-index="activeIndex"
      :anchor="anchor"
      :label="label"
      @select="choose"
    >
      <template #item="{ item, index }">
        <component :is="item.icon" v-if="item.icon" class="listbox-select__icon" aria-hidden="true" />
        <span class="listbox-select__option" :class="{ 'listbox-select__option--current': index === selectedIndex }">
          <slot name="label" :option="item">{{ item.label }}</slot>
        </span>
        <IconCheck v-if="variant === 'field' && index === selectedIndex" class="listbox-select__check" aria-hidden="true" />
      </template>
    </FloatingListbox>
  </span>
</template>

<style lang="scss" scoped>
// A dropdown whose list floats inside the content next to the button (see FloatingListbox) instead of a native
// select picker in the top layer, which lags behind native scrolling on iOS. The root takes the parent's class; the
// button fills it.
.listbox-select {
  display: inline-flex;
  min-width: 0;
}

.listbox-select__trigger {
  @include flex(row, flex-start, center, 0.3em);
  flex: 1;
  width: 100%;
  min-width: 0;
  padding: var(--listbox-select-padding, 0);
  border: none;
  border-radius: inherit;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: inherit;
  cursor: pointer;

  &:disabled {
    cursor: not-allowed;
  }
}

.listbox-select__value {
  @include truncate;
  flex: 1;
  min-width: 0;
  text-align: var(--listbox-select-align, start);
}

.listbox-select__chevron {
  flex-shrink: 0;
  width: 1em;
  height: 1em;
}

.listbox-select__icon {
  @include icon-size(var(--icon-size-sm));
  flex-shrink: 0;
}

.listbox-select__check {
  @include icon-size(var(--icon-size-sm));
  flex-shrink: 0;
  margin-inline-start: auto;
  color: var(--color-primary);
}

// Dialog fields: a form control with the look of the app's menus.
.listbox-select--field {
  display: flex;
  width: 100%;

  .listbox-select__trigger {
    @include control;
    gap: var(--space-sm);
    background: var(--color-surface);
  }

  .listbox-select__chevron {
    color: var(--color-text-muted);
  }

  .listbox-select__option--current {
    font-weight: var(--font-weight-semibold);
  }
}

// Sheet elements: the parent draws the frame (and the focus ring around it); the list shows every value and marks the
// current one.
.listbox-select--sheet {
  &:has(.listbox-select__trigger:focus-visible) {
    outline: var(--listbox-select-focus-ring, 2px solid var(--color-focus-ring));
    outline-offset: var(--listbox-select-focus-ring-offset, 2px);
  }

  .listbox-select__trigger:focus-visible {
    outline: none;
  }

  .listbox-select__label {
    @include sheet-marker;
  }

  .listbox-select__chevron {
    color: $sheet-accent;
    font-size: 0.7em;
  }

  .listbox-select__option--current {
    color: var(--color-primary);
  }
}

.listbox-select--sheet.listbox-select--disabled {
  opacity: 0.6;
}
</style>
