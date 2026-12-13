<script lang="ts" setup>
import { useEventListener } from "@vueuse/core";
import { computed, onBeforeUnmount, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import ProblemList from "@/components/sheet/ProblemList.vue";
import { problemsId } from "@/components/sheet/sheet-ids";
import { useTap } from "@/composables/use-tap";
import { gridAreaOf, type Rect } from "@/model/layout";
import type { ScriptError } from "@/script";
import { useEditorStore } from "@/stores/editor-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  ownerId: string;
  rect: Rect;
  errors: readonly ScriptError[];
}>();

defineSlots<{
  action?(props: { error: ScriptError }): unknown;
}>();

const { t } = useI18n();
const editor = useEditorStore();
const sheetStore = useSheetStore();

const panel = useTemplateRef("panel");
const opensToEnd = computed(() => props.rect.x + props.rect.w <= sheetStore.grid.columns / 2);

const badge = () => document.querySelector<HTMLElement>(`[data-problems-for="${CSS.escape(props.ownerId)}"]`);
const isInside = (target: EventTarget | null) => target instanceof Node && (panel.value?.contains(target) === true || badge()?.contains(target) === true);

useTap(document, (event, pressTarget) => {
  if (!isInside(pressTarget) && !isInside(event.target)) {
    editor.closeProblems();
  }
});

useEventListener(document, "keydown", (event: KeyboardEvent) => {
  if (event.key === "Escape") {
    event.preventDefault();
    badge()?.focus();
    editor.closeProblems();
  }
});

onBeforeUnmount(() => {
  if (editor.openProblems === props.ownerId) {
    editor.closeProblems();
  }
});
</script>

<template>
  <div class="problems-panel" :style="{ gridArea: gridAreaOf(rect) }" data-overlay>
    <section
      :id="problemsId(ownerId)"
      ref="panel"
      class="problems-panel__surface"
      :class="{ 'problems-panel__surface--to-end': opensToEnd }"
      :aria-label="t('sheet.problems', errors.length)"
    >
      <ProblemList :errors="errors">
        <template v-if="$slots.action" #action="{ error }">
          <slot name="action" :error="error" />
        </template>
      </ProblemList>
    </section>
  </div>
</template>

<style lang="scss" scoped>
// The problems of an element or a group, opened from its error badge. The panel is part of the page – drawn above all elements
// at the top-right corner of the element or group, right below the badge – instead of a top-layer popover: anchored popovers lag
// behind native scrolling on iOS, this one moves with the page. It keeps its size on screen at every zoom level.
.problems-panel {
  position: relative;
  z-index: 2147483647;
  pointer-events: none;
}

// Placed against the element's top-right corner and scaled back from there: below the badge (whose center sits on
// the corner) and towards the page's center, so it stays on the page.
.problems-panel__surface {
  position: absolute;
  top: 0;
  right: 0;
  width: max-content;
  max-width: min(18rem, calc(100vw - 2 * var(--space-md)));
  @include floating-surface;
  padding: var(--space-sm) var(--space-md);
  font-family: var(--font-family-base);
  font-size: var(--font-size-sm);
  font-style: normal;
  font-weight: var(--font-weight-regular);
  line-height: var(--line-height-base);
  text-align: start;
  white-space: normal;
  pointer-events: auto;
  @include keep-screen-size(100% 0, 0.625rem, 0.875rem);
  transition: opacity var(--duration-fast) var(--easing-standard);

  @starting-style {
    opacity: 0;
  }

  &--to-end {
    right: auto;
    left: 100%;
    @include keep-screen-size(0 0, -0.625rem, 0.875rem);
  }
}
</style>
