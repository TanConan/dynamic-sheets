<script lang="ts" setup generic="Tab extends string = string">
import { computed, nextTick, onMounted, ref, useId, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import AppTabs from "@/components/ui/AppTabs.vue";
import IconButton from "@/components/ui/IconButton.vue";
import MarkupToolbar from "@/components/ui/MarkupToolbar.vue";
import SearchField from "@/components/ui/SearchField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { focusTextControl } from "@/components/ui/text-control";
import { provideMarkupToolbarHost } from "@/composables/markup-toolbar-host";
import { useDialogLightDismiss } from "@/composables/use-dialog-light-dismiss";
import { useDialogResize } from "@/composables/use-dialog-resize";
import { focusOpensKeyboard } from "@/composables/use-tap";
import { MIN_DIALOG_HEIGHT } from "@/stores/settings-store";
import IconX from "~icons/lucide/x";

const props = withDefaults(
  defineProps<{
    title: string;
    size?: "sm" | "md" | "lg";
    searchLabel?: string;
    tabs?: readonly ChoiceOption<Tab>[];
    tabsLabel?: string;
    resizable?: boolean;
    heightKey?: string;
  }>(),
  { size: "md", searchLabel: undefined, tabs: undefined, tabsLabel: undefined, resizable: false, heightKey: undefined },
);

defineSlots<{
  default(props: { tab: Tab | undefined }): unknown;
  title?(): unknown;
  aboveTabs?(): unknown;
  footer?(): unknown;
}>();

const open = defineModel<boolean>("open", { required: true });
const search = defineModel<string>("search");
const tab = defineModel<Tab>("tab");

const { t } = useI18n();
const titleId = useId();
const dialog = useTemplateRef("dialog");
const resizeHandle = useTemplateRef("resizeHandle");

const contentShown = ref(open.value);
const isResizable = computed(() => props.resizable || search.value !== undefined || props.tabs !== undefined);
const { height } = useDialogResize(dialog, resizeHandle, () => props.heightKey);
const sizeStyle = computed(() =>
  isResizable.value
    ? { "--dialog-min-height": `${MIN_DIALOG_HEIGHT}px`, "--dialog-height": height.value === undefined ? undefined : `${height.value}px` }
    : undefined,
);

async function focusInitialControl(element: HTMLDialogElement) {
  element.focus();
  if (focusOpensKeyboard()) {
    return;
  }
  await nextTick();
  const control = element.querySelector<HTMLElement>("[data-autofocus]");
  if (control === null) {
    return;
  }
  const caret = Number.parseInt(control.dataset.caret ?? "", 10);
  focusTextControl(control, Number.isInteger(caret) ? { start: caret, end: caret } : "all");
}

function syncOpenState(isOpen: boolean) {
  const element = dialog.value;
  if (element === null) {
    return;
  }
  if (isOpen && !element.open) {
    contentShown.value = true;
    element.showModal();
    void focusInitialControl(element);
  } else if (!isOpen && element.open) {
    element.close();
  }
}

function dismiss() {
  dialog.value?.close();
}

async function hideContentWhenClosed(element: HTMLDialogElement) {
  await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
  if (!element.open) {
    contentShown.value = false;
  }
}

function handleClose() {
  open.value = false;
  void nextTick(() => syncOpenState(open.value));
  if (dialog.value !== null) {
    void hideContentWhenClosed(dialog.value);
  }
}

useDialogLightDismiss(dialog, dismiss);

const markupField = provideMarkupToolbarHost();

watch(open, syncOpenState);
onMounted(() => syncOpenState(open.value));
</script>

<template>
  <dialog
    ref="dialog"
    class="app-dialog"
    :class="[`app-dialog--${size}`, { 'app-dialog--resizable': isResizable }]"
    :style="sizeStyle"
    closedby="any"
    tabindex="-1"
    :aria-labelledby="titleId"
    @close="handleClose"
  >
    <span
      v-if="isResizable"
      ref="resizeHandle"
      class="app-dialog__resize-handle"
      role="separator"
      aria-orientation="horizontal"
      tabindex="0"
      :aria-label="t('appDialog.resize')"
      :aria-valuenow="height === undefined ? undefined : Math.round(height)"
    />
    <header class="app-dialog__header">
      <h2 :id="titleId" class="app-dialog__title">
        <slot name="title">{{ title }}</slot>
      </h2>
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
      <div v-if="contentShown" class="app-dialog__content" :class="{ 'app-dialog__content--tabbed': tabs !== undefined }">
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
    <MarkupToolbar v-if="contentShown" :field="markupField" />
  </dialog>
</template>

<style lang="scss" scoped>
// Mobile first: a bottom sheet that slides up. It lives in the area below the app header (anchor `--app-header`)
// and sits at its bottom, so at most it reaches up to the header. From `sm` on: a centered dialog that fades and
// scales in.
// Its content is rendered only while it is open (and until its closing animation has ended), so closed dialogs cost
// nothing while the sheet changes.
// The dialog itself never scrolls (the UA makes modal dialogs scrollable); only its body does. The dialog itself gets
// the initial focus, so opening it does not highlight the close button – unless a control is marked with
// `data-autofocus` (the `autofocus` prop of `TextField`): that one is focused, with its text selected. Not on touch
// screens, where focusing a field would open the keyboard before the user asked for it.
// Its header is the anchor `--dialog-header`, scoped to the dialog, and the dialog names it in `--header-anchor`: UI
// that peeks out of a header (the markup toolbar of a field in the dialog) hangs below the dialog's header instead of
// the app header.
.app-dialog {
  --header-anchor: --dialog-header;

  anchor-scope: --dialog-header;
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

  // A dialog whose content changes while it is open – filtered by its search or switched by its tabs, or passing
  // `resizable` – keeps one height, so it does not jump in size. Its height can be changed with the handle at its top
  // edge (`useDialogResize`); every resizable dialog shares that height (`dialogHeight` of the settings store), unless
  // it passes a `height-key` of its own. Without a stored height it fills the available height on phones and is a bit
  // lower on larger screens. `--dialog-growth` says how a resize moves the edges: the bottom sheet only moves its top
  // (1), the centered dialog grows at both edges (2).
  &--resizable {
    --dialog-default-height: var(--dialog-max-height);
    --dialog-growth: 1;

    height: clamp(min(var(--dialog-min-height), var(--dialog-max-height)), var(--dialog-height, var(--dialog-default-height)), var(--dialog-max-height));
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

    &.app-dialog--resizable {
      --dialog-default-height: min(var(--dialog-max-height), 44rem);
      --dialog-growth: 2;
    }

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

// The resize handle: a grip centered above the header, in a row of its own so it never covers header content. Its hit
// area is larger than the grip, and taller on touch screens; arrow keys resize the dialog too.
.app-dialog__resize-handle {
  display: grid;
  flex-shrink: 0;
  align-self: center;
  place-items: center;
  width: 4rem;
  height: var(--space-sm);
  border-radius: var(--radius-full);
  cursor: ns-resize;
  touch-action: none;

  &::before {
    content: "";
    width: 2.5rem;
    height: 4px;
    border-radius: var(--radius-full);
    background: var(--color-border-strong);
    transition: background-color var(--duration-fast) var(--easing-standard);
  }

  &:hover::before,
  &:active::before {
    background: var(--color-text-muted);
  }

  &:focus-visible {
    @include focus-ring(0);
  }

  @media (pointer: coarse) {
    height: var(--space-lg);
  }
}

// Below the resize handle, the header needs no padding of its own at the top. Only its own header: a dialog nested
// in a resizable one (e.g. Edit image in the Resources dialog) keeps its padding.
.app-dialog--resizable > .app-dialog__header {
  padding-block-start: 0;
}

// Header and footer do not start any pan gesture, so dragging them never moves the sheet or the page.
.app-dialog__header,
.app-dialog__footer {
  touch-action: none;
}

.app-dialog__header {
  anchor-name: --dialog-header;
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
