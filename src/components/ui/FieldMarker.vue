<script lang="ts">
export interface FieldMarkerInfo {
  symbol: string;
  title: string;
  description: string;
  example?: string;
  type?: string;
}

const PARTS = ["title", "description", "example", "type"] as const;

export function fieldMarkerDescriptionIds(popoverId: string, marker: FieldMarkerInfo) {
  return PARTS.filter((part) => marker[part] !== undefined)
    .map((part) => `${popoverId}-${part}`)
    .join(" ");
}
</script>

<script lang="ts" setup>
import { useId } from "vue";
import { useI18n } from "vue-i18n";

defineProps<{
  marker: FieldMarkerInfo;
  popoverId: string;
}>();

const { t } = useI18n();
const anchorName = `--field-marker-${useId()}`;
</script>

<template>
  <span class="field-marker">
    <button type="button" class="field-marker__button" :popovertarget="popoverId" :aria-label="marker.title" :style="`anchor-name: ${anchorName}`">
      {{ marker.symbol }}
    </button>
    <span :id="popoverId" popover class="field-marker__popover" :style="`position-anchor: ${anchorName}`" @click.prevent>
      <span :id="`${popoverId}-title`" class="field-marker__title">{{ marker.title }}</span>
      <span :id="`${popoverId}-description`" class="field-marker__description">{{ marker.description }}</span>
      <span v-if="marker.example" :id="`${popoverId}-example`" class="field-marker__row">
        {{ t("fieldMarker.example") }}
        <code class="field-marker__code">{{ marker.example }}</code>
      </span>
      <span v-if="marker.type" :id="`${popoverId}-type`" class="field-marker__row">
        {{ t("fieldMarker.type") }}
        <code class="field-marker__code field-marker__code--type">{{ marker.type }}</code>
      </span>
    </span>
  </span>
</template>

<style lang="scss" scoped>
.field-marker {
  display: contents;
}

// A small chip that explains what a field expects; tapping or clicking it opens the explanation.
.field-marker__button {
  @include flex(row, center, center);
  width: 100%;
  height: 100%;
  border-radius: var(--radius-sm);
  background: var(--color-surface-hover);
  color: var(--color-text-muted);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  -webkit-tap-highlight-color: transparent;
  transition:
    background var(--duration-fast) var(--easing-standard),
    color var(--duration-fast) var(--easing-standard);

  &:hover,
  &:has(+ :popover-open) {
    background: var(--color-border);
    color: var(--color-text);
  }

  &:focus-visible {
    outline: 2px solid var(--color-focus-ring);
    outline-offset: 1px;
  }
}

.field-marker__popover {
  @include popover-surface;
  max-width: min(18rem, calc(100vw - 2 * var(--space-md)));
  margin-block: var(--space-2xs);
  padding: var(--space-sm) var(--space-md);
  font-size: var(--font-size-sm);
  position-area: block-end span-inline-end;
  position-try-fallbacks:
    flip-block,
    flip-inline,
    flip-block flip-inline;
  flex-direction: column;
  gap: var(--space-2xs);

  &:popover-open {
    display: flex;
  }
}

.field-marker__title {
  font-weight: var(--font-weight-semibold);
}

.field-marker__description {
  color: var(--color-text-muted);
}

.field-marker__row {
  @include flex(row, flex-start, baseline, var(--space-xs));
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

.field-marker__code {
  padding: 0 var(--space-2xs);
  border-radius: var(--radius-sm);
  background: var(--color-surface-hover);
  color: var(--color-text);
  font-family: var(--font-family-mono);

  &--type {
    color: var(--color-primary);
    font-weight: var(--font-weight-medium);
  }
}
</style>
