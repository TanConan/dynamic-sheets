<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import { newElementIcon } from "@/components/sheet/element-icons";
import MenuGroup from "@/components/ui/MenuGroup.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import { elementTypeGroups, type NewElement } from "@/model/elements";

const emit = defineEmits<{
  select: [entry: NewElement];
}>();

const { t } = useI18n();

function labelOf({ type, display }: NewElement) {
  return type === "shape" && display !== undefined ? t(`displays.shape.${display}`) : t(`elements.types.${type}`);
}
</script>

<template>
  <MenuGroup v-for="group in elementTypeGroups" :key="group.kind" :label="t(`elements.groups.${group.kind}`)">
    <MenuItem v-for="entry in group.entries" :key="labelOf(entry)" :icon="newElementIcon(entry)" @select="emit('select', entry)">
      {{ labelOf(entry) }}
    </MenuItem>
  </MenuGroup>
</template>
