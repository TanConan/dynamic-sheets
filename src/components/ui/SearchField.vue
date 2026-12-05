<script lang="ts" setup>
import { useEventListener } from "@vueuse/core";
import { useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import IconButton from "@/components/ui/IconButton.vue";
import { commandKey, hasCommandModifier } from "@/components/ui/shortcut-keys";
import IconSearch from "~icons/lucide/search";
import IconX from "~icons/lucide/x";

const props = defineProps<{
  label: string;
  placeholder?: string;
  findShortcut?: boolean;
}>();

const model = defineModel<string>({ required: true });

const { t } = useI18n();
const input = useTemplateRef("input");

function clear() {
  model.value = "";
  input.value?.focus();
}

function clearOnEscape(event: KeyboardEvent) {
  if (event.key === "Escape" && model.value !== "") {
    event.preventDefault();
    event.stopPropagation();
    model.value = "";
  }
}

function focusOnFind(event: KeyboardEvent) {
  const field = input.value;
  if (!props.findShortcut || field === null || !isFind(event) || !field.checkVisibility() || !sharesDialog(field, event.target)) {
    return;
  }
  event.preventDefault();
  field.focus();
  field.select();
}

function isFind(event: KeyboardEvent) {
  return hasCommandModifier(event) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "f";
}

function sharesDialog(field: HTMLElement, target: EventTarget | null) {
  const targetDialog = target instanceof Element ? target.closest("dialog") : null;
  return targetDialog === field.closest("dialog");
}

useEventListener(window, "keydown", focusOnFind);

defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
  <div class="search-field" role="search">
    <IconSearch class="search-field__icon" aria-hidden="true" />
    <input
      ref="input"
      v-model="model"
      type="search"
      class="search-field__input"
      :aria-label="label"
      :placeholder="placeholder ?? label"
      :aria-keyshortcuts="findShortcut ? 'Control+F Meta+F' : undefined"
      autocomplete="off"
      spellcheck="false"
      enterkeyhint="search"
      @keydown="clearOnEscape"
    />
    <IconButton v-if="model !== ''" class="search-field__clear" :icon="IconX" :label="t('searchField.clear')" size="sm" @click="clear" />
    <kbd v-else-if="findShortcut" class="search-field__shortcut" aria-hidden="true">{{ commandKey }}F</kbd>
  </div>
</template>

<style lang="scss" scoped>
// A text field with a search icon at its start and a clear button at its end (instead of the browser's own). Escape
// clears a filled field first, so it does not close the dialog around it right away.
.search-field {
  position: relative;
  display: block;
  min-width: 0;
  container-type: inline-size;
}

.search-field__icon {
  @include icon-size(var(--icon-size-sm));
  position: absolute;
  top: 50%;
  inset-inline-start: var(--space-sm);
  color: var(--color-text-muted);
  pointer-events: none;
  translate: 0 -50%;
}

.search-field__input {
  @include control;
  width: 100%;
  padding-inline: calc(var(--space-sm) + var(--icon-size-sm) + var(--space-xs)) calc(var(--control-height-sm) + var(--space-2xs));
  appearance: none;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &::-webkit-search-cancel-button {
    appearance: none;
  }
}

// The shortcut hint is shown with a mouse or trackpad only, and only when the field has room for it next to the
// placeholder.
.search-field__shortcut {
  position: absolute;
  top: 50%;
  inset-inline-end: var(--space-sm);
  display: none;
  color: var(--color-text-muted);
  font-family: inherit;
  font-size: var(--font-size-xs);
  pointer-events: none;
  translate: 0 -50%;

  @media (pointer: fine) {
    @container (width >= 12rem) {
      display: inline;
    }
  }
}

.search-field__clear {
  position: absolute;
  top: 50%;
  inset-inline-end: var(--space-2xs);
  translate: 0 -50%;
}
</style>
