<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { problemsId } from "@/components/sheet/sheet-ids";
import { useEditorStore } from "@/stores/editor-store";

const props = defineProps<{
  elementId: string;
  count: number;
}>();

const { t } = useI18n();
const editor = useEditorStore();

const expanded = computed(() => editor.openProblems === props.elementId);
</script>

<template>
  <button
    type="button"
    class="element-error-badge"
    :aria-label="t('sheet.problems', count)"
    :title="t('sheet.problems', count)"
    :aria-expanded="expanded"
    :aria-controls="expanded ? problemsId(elementId) : undefined"
    :data-problems-for="elementId"
    @click="editor.toggleProblems(elementId)"
  >
    {{ count }}
  </button>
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
  transform-origin: 100% 0;
  transform: scale(calc(1 / var(--sheet-zoom, 1))) translate(var(--badge-offset-x, 50%), var(--badge-offset-y, -50%));

  // Larger invisible hit area for fingers.
  @media (pointer: coarse) {
    &::after {
      content: "";
      position: absolute;
      inset: -0.625rem;
    }
  }
}
</style>
