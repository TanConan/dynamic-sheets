<script lang="ts" setup>
import { computed } from "vue";

import { flowNodesOfParts } from "@/components/sheet/rendered-parts";
import RichFlow from "@/components/sheet/RichFlow.vue";
import RichInline from "@/components/sheet/RichInline.vue";
import { layoutFlow, type StringPart } from "@/script";
import type { ImageSize } from "@/script/image-size";

const props = defineProps<{
  parts: readonly StringPart[];
  imageSize?: ImageSize | undefined;
  blocks?: boolean;
}>();

const nodes = computed(() => flowNodesOfParts(props.parts, props.imageSize));
const flow = computed(() => (props.blocks ? layoutFlow(nodes.value) : undefined));
</script>

<template>
  <RichFlow v-if="flow" :items="flow" />
  <RichInline v-else :nodes="nodes" />
</template>
