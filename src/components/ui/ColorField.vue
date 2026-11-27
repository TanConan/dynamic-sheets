<script lang="ts" setup>
import { useClipboard, useTimeoutFn } from "@vueuse/core";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import FormField from "@/components/ui/FormField.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { cssColorToHex } from "@/model/color";
import IconCheck from "~icons/lucide/check";
import IconClipboardPaste from "~icons/lucide/clipboard-paste";
import IconCopy from "~icons/lucide/copy";
import IconX from "~icons/lucide/x";

defineProps<{
  label: string;
  hint?: string;
  error?: string;
  hideLabel?: boolean;
}>();

const model = defineModel<string>({ required: true });

const FEEDBACK_DURATION = 1500;

const { t } = useI18n();
const { copy, copied, isSupported: canCopy } = useClipboard({ copiedDuring: FEEDBACK_DURATION });
const canReadClipboard = typeof navigator.clipboard?.readText === "function";

const pasteFailed = ref(false);
const { start: resetPasteFeedback } = useTimeoutFn(() => (pasteFailed.value = false), FEEDBACK_DURATION, { immediate: false });

const pasteLabel = computed(() => (pasteFailed.value ? t("colorField.pasteFailed") : t("common.paste")));

function applyColor(text: string) {
  const hex = cssColorToHex(text);
  if (hex === undefined) {
    pasteFailed.value = true;
    resetPasteFeedback();
    return;
  }
  pasteFailed.value = false;
  model.value = hex;
}

function handlePaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData("text/plain");
  if (text !== undefined) {
    event.preventDefault();
    applyColor(text);
  }
}

async function pasteFromClipboard() {
  try {
    applyColor(await navigator.clipboard.readText());
  } catch {
    applyColor("");
  }
}
</script>

<template>
  <FormField :label="label" :hint="hint" :error="error" :hide-label="hideLabel" inline>
    <template #default="{ control }">
      <span class="color-field" @paste="handlePaste">
        <input v-bind="control" v-model="model" class="color-field__input" type="color" :aria-label="label" />
        <output class="color-field__value" :for="control.id">{{ model }}</output>
        <span class="color-field__actions">
          <IconButton
            v-if="canCopy"
            :icon="copied ? IconCheck : IconCopy"
            :label="copied ? t('common.copied') : t('common.copy')"
            size="sm"
            :class="{ 'color-field__action--success': copied }"
            @click="copy(model.toUpperCase())"
          />
          <IconButton
            v-if="canReadClipboard"
            :icon="pasteFailed ? IconX : IconClipboardPaste"
            :label="pasteLabel"
            size="sm"
            :class="{ 'color-field__action--failure': pasteFailed }"
            @click="pasteFromClipboard"
          />
        </span>
      </span>
    </template>
  </FormField>
</template>

<style lang="scss" scoped>
.color-field {
  @include flex(row, flex-start, center, var(--space-sm));
}

.color-field__input {
  @include control;
  width: calc(var(--control-height) * 1.5);
  padding: 3px;
  cursor: pointer;

  &::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  &::-webkit-color-swatch {
    border: none;
    border-radius: var(--radius-sm);
  }
}

.color-field__value {
  cursor: pointer;
  font-family: var(--font-family-mono);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  text-transform: uppercase;
}

.color-field__actions {
  @include flex(row, flex-start, center, var(--space-2xs));
}

.color-field__action--success :deep(.icon-button__icon) {
  color: var(--color-success);
}

.color-field__action--failure :deep(.icon-button__icon) {
  color: var(--color-danger);
}
</style>
