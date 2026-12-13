<script lang="ts" setup>
import { computed } from "vue";

import { functionContentSchema } from "@/model/sheet-functions";
import IconSquareFunction from "~icons/lucide/square-function";

const props = defineProps<{
  content: unknown;
  title: string;
}>();

const parameters = computed(() => {
  const content = functionContentSchema.safeParse(props.content).data;
  return content === undefined ? undefined : `(${content.params.map((param) => (param.ref ? `ref ${param.name}` : param.name)).join(", ")})`;
});
</script>

<template>
  <span v-if="parameters" class="function-preview" :title="title">
    <IconSquareFunction class="function-preview__icon" aria-hidden="true" />
    <code class="function-preview__parameters">{{ parameters }}</code>
  </span>
</template>

<style lang="scss" scoped>
// The parameters of a function's content, where other resources show their swatch or silhouette.
.function-preview {
  @include flex(row, flex-start, center, var(--space-2xs));
  min-width: 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

.function-preview__icon {
  @include icon-size(var(--icon-size-sm));
  flex-shrink: 0;
}

.function-preview__parameters {
  @include truncate;
  font-family: var(--font-family-mono);
}
</style>
