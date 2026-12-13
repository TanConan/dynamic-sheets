<script lang="ts" setup>
import { useTemplateRef, watch } from "vue";

import RichText from "@/components/sheet/RichText.vue";
import AppToast from "@/components/ui/AppToast.vue";
import { useDialogStore } from "@/stores/dialog-store";
import { useToastStore } from "@/stores/toast-store";

const toasts = useToastStore();
const dialogs = useDialogStore();
const stack = useTemplateRef("stack");

function bringToFront() {
  const element = stack.value;
  if (element === null) {
    return;
  }
  if (element.matches(":popover-open")) {
    element.hidePopover();
  }
  if (toasts.toasts.length > 0) {
    element.showPopover();
  }
}

watch([() => toasts.toasts, () => dialogs.current], bringToFront, { flush: "post" });
</script>

<template>
  <section ref="stack" class="toast-stack" popover="manual">
    <AppToast
      v-for="toast in toasts.toasts"
      :key="toast.id"
      :icon="toast.icon"
      :tone="toast.tone"
      :action-label="toast.action?.label"
      @action="toasts.runAction(toast.id)"
      @dismiss="toasts.dismiss(toast.id)"
    >
      <RichText :text="toast.message" />
    </AppToast>
  </section>
</template>

<style lang="scss" scoped>
// Toasts at the top of the screen on phones (dialogs are bottom sheets there) and at the bottom on larger screens. The
// stack is a popover so it stays above open dialogs; it is shown again whenever a dialog opens, because the element
// shown last is on top of the top layer.
.toast-stack {
  position: fixed;
  inset: calc(var(--space-xs) + env(safe-area-inset-top)) 0 auto 0;
  width: min(28rem, calc(100% - 2 * var(--space-md)));
  margin: 0 auto;
  padding: 0;
  border: 0;
  background: transparent;
  overflow: visible;

  @include respond-to(sm) {
    inset: auto 0 calc(var(--space-md) + env(safe-area-inset-bottom)) 0;
  }

  &:popover-open {
    @include flex(column, flex-start, stretch, var(--space-xs));
  }
}
</style>
