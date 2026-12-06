<script lang="ts" setup generic="Tab extends string = string">
import { nextTick, onMounted, useId, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import AppTabs from "@/components/ui/AppTabs.vue";
import IconButton from "@/components/ui/IconButton.vue";
import SearchField from "@/components/ui/SearchField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useDialogLightDismiss } from "@/composables/use-dialog-light-dismiss";
import IconX from "~icons/lucide/x";

withDefaults(
  defineProps<{
    title: string;
    size?: "sm" | "md" | "lg";
    searchLabel?: string;
    tabs?: readonly ChoiceOption<Tab>[];
    tabsLabel?: string;
  }>(),
  { size: "md", searchLabel: undefined, tabs: undefined, tabsLabel: undefined },
);

defineSlots<{
  default(props: { tab: Tab | undefined }): unknown;
  aboveTabs?(): unknown;
  footer?(): unknown;
}>();

const open = defineModel<boolean>("open", { required: true });
const search = defineModel<string>("search");
const tab = defineModel<Tab>("tab");

const { t } = useI18n();
const titleId = useId();
const dialog = useTemplateRef("dialog");

async function focusInitialControl(element: HTMLDialogElement) {
  element.focus();
  await nextTick();
  const control = element.querySelector<HTMLElement>("[autofocus]");
  control?.focus();
  if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
    control.select();
  }
}

function syncOpenState(isOpen: boolean) {
  const element = dialog.value;
  if (element === null) {
    return;
  }
  if (isOpen && !element.open) {
    element.showModal();
    void focusInitialControl(element);
  } else if (!isOpen && element.open) {
    element.close();
  }
}

function dismiss() {
  dialog.value?.close();
}

function handleClose() {
  open.value = false;
  void nextTick(() => syncOpenState(open.value));
}

useDialogLightDismiss(dialog, dismiss);

watch(open, syncOpenState);
onMounted(() => syncOpenState(open.value));
</script>

<template>
  <dialog
    ref="dialog"
    class="app-dialog"
    :class="[`app-dialog--${size}`, { 'app-dialog--full-height': search !== undefined || tabs !== undefined }]"
    closedby="any"
    tabindex="-1"
    :aria-labelledby="titleId"
    @close="handleClose"
  >
    <header class="app-dialog__header">
      <h2 :id="titleId" class="app-dialog__title">{{ title }}</h2>
      <SearchField
        v-if="search !== undefined"
        class="app-dialog__search"
        :model-value="search"
        find-shortcut
        :label="searchLabel ?? t('common.search')"
        :placeholder="t('common.search')"
        @update:model-value="search = $event"
      />
      <form method="dialog">
        <IconButton :icon="IconX" :label="t('common.close')" type="submit" />
      </form>
    </header>

    <div class="app-dialog__body">
      <div class="app-dialog__content" :class="{ 'app-dialog__content--tabbed': tabs !== undefined }">
        <div v-if="tabs !== undefined && $slots.aboveTabs" class="app-dialog__above-tabs">
          <slot name="aboveTabs" />
        </div>
        <AppTabs
          v-if="tabs !== undefined && tab !== undefined"
          class="app-dialog__tabs"
          :model-value="tab"
          :label="tabsLabel ?? title"
          :tabs="tabs"
          @update:model-value="tab = $event"
        >
          <slot :tab="tab" />
        </AppTabs>
        <slot v-else :tab="tab" />
      </div>
    </div>

    <footer v-if="$slots.footer" class="app-dialog__footer">
      <slot name="footer" />
    </footer>
  </dialog>
</template>

<style lang="scss" scoped>
// Mobile first: a bottom sheet that slides up. It lives in the area below the app header (anchor `--app-header`)
// and sits at its bottom, so at most it reaches up to the header. From `sm` on: a centered dialog that fades and
// scales in.
// The dialog itself never scrolls (the UA makes modal dialogs scrollable); only its body does. The dialog itself gets
// the initial focus, so opening it does not highlight the close button – unless a control is marked with `autofocus`
// (`TextField` has the prop): that one is focused, with its text selected.
.app-dialog {
  --dialog-width: 32rem;
  --dialog-max-height: 100%;

  position: fixed;
  inset: auto 0 0;
  position-anchor: --app-header;
  position-area: bottom span-all;
  align-self: end;
  width: 100%;
  max-width: 100%;
  max-height: var(--dialog-max-height);
  margin: 0;
  overflow: hidden;
  overscroll-behavior: contain;
  padding: 0;
  border: none;
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-lg);
  flex-direction: column;
  translate: 0 100%;
  transition:
    translate var(--duration-base) var(--easing-standard),
    opacity var(--duration-base) var(--easing-standard),
    scale var(--duration-base) var(--easing-standard),
    display var(--duration-base) allow-discrete,
    overlay var(--duration-base) allow-discrete;

  &:focus {
    outline: none;
  }

  &[open] {
    display: flex;
    translate: 0 0;

    @starting-style {
      translate: 0 100%;
    }
  }

  &::backdrop {
    background: transparent;
    transition:
      background-color var(--duration-base) var(--easing-standard),
      display var(--duration-base) allow-discrete,
      overlay var(--duration-base) allow-discrete;
  }

  &[open]::backdrop {
    background: var(--color-backdrop);

    @starting-style {
      background: transparent;
    }
  }

  &--sm {
    --dialog-width: 24rem;
  }

  &--lg {
    --dialog-width: 48rem;
  }

  // A dialog whose content changes while it is open – filtered by its search or switched by its tabs – always has its
  // full height, so it does not jump in size.
  &--full-height {
    height: var(--dialog-max-height);
  }

  @include respond-to(sm) {
    position-area: none;
    align-self: auto;
    inset: 0;
    width: calc(100% - 2 * var(--space-xl));
    max-width: var(--dialog-width);
    --dialog-max-height: calc(100dvh - 2 * var(--space-xl));
    margin: auto;
    border-radius: var(--radius-lg);
    translate: none;
    opacity: 0;
    scale: 0.96;

    &[open] {
      translate: none;
      opacity: 1;
      scale: 1;

      @starting-style {
        opacity: 0;
        scale: 0.96;
      }
    }
  }
}

// Header and footer do not start any pan gesture, so dragging them never moves the sheet or the page.
.app-dialog__header,
.app-dialog__footer {
  touch-action: none;
}

.app-dialog__header {
  @include flex(row, space-between, center, var(--space-sm));
  flex-shrink: 0;
  padding: var(--space-xs) var(--space-xs) var(--space-xs) var(--space-lg);
  border-bottom: 1px solid var(--color-border);
}

.app-dialog__title {
  @include truncate;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
}

// The search field (with `v-model:search`) sits between the title and the close button. It takes the room the title
// leaves, at least 6rem; only below that the title is truncated. It sits at the end, next to the close button.
.app-dialog__search {
  flex: 1 1 0;
  min-width: 6rem;
  max-width: 20rem;
  margin-inline-start: auto;
}

// `flex: 1` (a 0% basis) would collapse the body to zero height in Safari, because the dialog has no definite
// height. An auto basis sizes it to its content; `min-height: 0` lets it shrink and scroll within max-height.
// The body only scrolls; its padding lives on the content inside. Sticky content sticks below the padding of its
// scroll container, so without padding there `top: 0` is the visible top edge of the body.
.app-dialog__body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

// With `tabs` the tab bar comes first, right at the top edge of the body where it sticks, so it never moves while the
// body scrolls. It spans the full width of the body, so tabs that do not fit scroll out at the edge of the dialog;
// the tabs and the panel get the dialog's padding as `--app-tabs-inset`.
.app-dialog__content {
  padding: var(--space-lg);

  &--tabbed {
    padding-block-start: 0;
    padding-inline: 0;
  }
}

.app-dialog__tabs {
  --app-tabs-inset: var(--space-lg);
}

// Content above the tab bar (`aboveTabs`, e.g. the problems of an element) belongs to every tab. It scrolls away with
// the body, while the tab bar sticks. When the slot renders nothing (only a comment), it takes no room.
.app-dialog__above-tabs {
  padding: var(--space-lg) var(--space-lg) var(--space-md);

  &:empty {
    display: none;
  }
}

.app-dialog__footer {
  @include flex(row, flex-end, center, var(--space-sm));
  flex-shrink: 0;
  flex-wrap: wrap;
  padding: var(--space-sm) var(--space-lg) calc(var(--space-sm) + env(safe-area-inset-bottom));
  border-top: 1px solid var(--color-border);

  @include respond-to(sm) {
    padding-bottom: var(--space-sm);
  }
}
</style>
