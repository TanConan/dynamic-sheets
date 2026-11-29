<script lang="ts" setup>
import { useId } from "vue";
import { useI18n } from "vue-i18n";

import { useScriptErrorMessage } from "@/composables/use-script-error-message";
import { scriptErrorKey, type ScriptError } from "@/script";

defineProps<{
  errors: readonly ScriptError[];
}>();

const { t } = useI18n();
const errorMessage = useScriptErrorMessage();

const id = useId();
const anchorName = `--error-badge-${id}`;
</script>

<template>
  <button
    type="button"
    class="element-error-badge"
    :popovertarget="id"
    :aria-label="t('sheet.problems', errors.length)"
    :title="t('sheet.problems', errors.length)"
    :style="`anchor-name: ${anchorName}`"
  >
    {{ errors.length }}
  </button>
  <div :id="id" popover class="element-error-badge__popover" :style="`position-anchor: ${anchorName}`">
    <p class="element-error-badge__title">{{ t("sheet.problems", errors.length) }}</p>
    <ul class="element-error-badge__list">
      <li v-for="error in errors" :key="scriptErrorKey(error)">{{ errorMessage(error) }}</li>
    </ul>
  </div>
</template>

<style lang="scss" scoped>
.element-error-badge {
  @include flex(row, center, center);
  position: absolute;
  top: 0;
  right: 0;
  z-index: 1;
  min-width: 1.25rem;
  height: 1.25rem;
  padding: 0 0.3rem;
  border: 2px solid var(--sheet-paper);
  border-radius: var(--radius-full);
  background: var(--color-danger);
  color: var(--color-on-danger);
  font-family: var(--font-family-base);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  font-style: normal;
  line-height: 1;
  translate: 50% -50%;
  zoom: calc(1 / var(--sheet-zoom, 1));

  // Larger invisible hit area for fingers.
  @media (pointer: coarse) {
    &::after {
      content: "";
      position: absolute;
      inset: -0.625rem;
    }
  }
}

.element-error-badge__popover {
  @include popover-surface;
  max-width: min(18rem, calc(100vw - 2 * var(--space-md)));
  margin-block: var(--space-2xs);
  padding: var(--space-sm) var(--space-md);
  font-family: var(--font-family-base);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-regular);
  text-align: start;
  zoom: calc(1 / var(--sheet-zoom, 1));
  position-area: block-end span-inline-start;
  position-try-fallbacks:
    flip-block,
    flip-inline,
    flip-block flip-inline;
}

.element-error-badge__title {
  margin-bottom: var(--space-2xs);
  color: var(--color-danger);
  font-weight: var(--font-weight-semibold);
}

.element-error-badge__list {
  @include flex(column, flex-start, stretch, var(--space-2xs));
  padding-left: var(--space-md);
  list-style: disc;
}
</style>
