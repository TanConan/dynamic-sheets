<script lang="ts" setup>
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";

defineProps<{
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
}>();

const emit = defineEmits<{
  confirm: [];
  cancel: [];
}>();

const open = defineModel<boolean>("open", { required: true });

function cancel() {
  open.value = false;
  emit("cancel");
}
</script>

<template>
  <AppDialog :open="open" :title="title" size="sm" @update:open="(value) => value || cancel()">
    <p class="confirm-dialog__message">{{ message }}</p>
    <slot />
    <template #footer>
      <AppButton @click="cancel">{{ cancelLabel }}</AppButton>
      <AppButton variant="danger" @click="emit('confirm')">{{ confirmLabel }}</AppButton>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
.confirm-dialog__message {
  margin-bottom: var(--space-sm);
  font-size: var(--font-size-sm);
}
</style>
