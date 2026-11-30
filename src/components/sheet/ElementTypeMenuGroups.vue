<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import { elementIcons } from "@/components/sheet/element-icons";
import MenuGroup from "@/components/ui/MenuGroup.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import { elementTypeGroups, type ElementType } from "@/model/elements";

const emit = defineEmits<{
  select: [type: ElementType];
}>();

const { t } = useI18n();
</script>

<template>
  <MenuGroup v-for="group in elementTypeGroups" :key="group.kind" :label="t(`elements.groups.${group.kind}`)">
    <MenuItem v-for="type in group.types" :key="type" :icon="elementIcons[type]" @select="emit('select', type)">
      {{ t(`elements.types.${type}`) }}
    </MenuItem>
  </MenuGroup>
</template>
