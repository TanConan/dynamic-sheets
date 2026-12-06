<script lang="ts" setup>
withDefaults(
  defineProps<{
    legend?: string;
    columns?: 1 | 2;
    highlightKey?: string;
  }>(),
  { legend: undefined, columns: 1, highlightKey: undefined },
);
</script>

<template>
  <fieldset class="field-group" :class="`field-group--columns-${columns}`">
    <legend v-if="legend !== undefined" class="field-group__legend">{{ legend }}</legend>
    <div class="field-group__fields" :data-highlight-key="highlightKey">
      <slot />
    </div>
  </fieldset>
</template>

<style lang="scss" scoped>
// A group of dialog fields, in one or two columns. Without a `legend` the group is named by what holds it (a tab).
// `highlightKey` marks the fields (not the legend) as one highlight target.
.field-group {
  min-inline-size: 0;
  border: none;
  container-type: inline-size;
}

.field-group__legend {
  margin-bottom: var(--space-sm);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.field-group__fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-md);
}

@container (width >= 24rem) {
  .field-group--columns-2 .field-group__fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
