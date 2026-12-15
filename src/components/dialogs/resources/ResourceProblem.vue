<script lang="ts" setup>
import IconCircleAlert from "~icons/lucide/circle-alert";

defineProps<{
  message: string;
  wrap?: boolean;
}>();
</script>

<template>
  <span class="resource-problem" :class="{ 'resource-problem--wrap': wrap }" :title="message">
    <IconCircleAlert class="resource-problem__icon" aria-hidden="true" />
    <span class="resource-problem__text">{{ message }}</span>
  </span>
</template>

<style lang="scss" scoped>
// The problem of a resource in its row (in place of its details): an alert icon and the message in one line, cut off at
// the end (the title shows all of it). `wrap` lets a long message wrap instead, for rows whose text wraps (the Variables
// tab). The text gives the baseline, so it lines up with the key next to it.
.resource-problem {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-2xs);
  min-width: 0;
  color: var(--color-danger);
  font-size: var(--font-size-xs);
}

// Centered on the first line of the message, also when it wraps.
.resource-problem__icon {
  @include icon-size(0.75rem);
  flex-shrink: 0;
  align-self: flex-start;
  margin-block-start: calc((1lh - 0.75rem) / 2);
}

.resource-problem__text {
  @include truncate;
  min-width: 0;
}

.resource-problem--wrap .resource-problem__text {
  overflow: visible;
  overflow-wrap: anywhere;
  white-space: normal;
}
</style>
