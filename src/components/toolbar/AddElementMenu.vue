<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import { elementIcons } from "@/components/sheet/element-icons";
import AppButton from "@/components/ui/AppButton.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import PopoverMenu from "@/components/ui/PopoverMenu.vue";
import { useAddElement } from "@/composables/use-add-element";
import { elementTypes } from "@/model/elements";
import IconPlus from "~icons/lucide/plus";

const { t } = useI18n();
const { addInView } = useAddElement();
</script>

<template>
  <PopoverMenu>
    <template #trigger="{ trigger }">
      <AppButton v-bind="trigger" variant="primary" :icon="IconPlus">{{ t("toolbar.add") }}</AppButton>
    </template>
    <MenuItem v-for="type in elementTypes" :key="type" :icon="elementIcons[type]" @select="addInView(type)">
      {{ t(`elements.types.${type}`) }}
    </MenuItem>
  </PopoverMenu>
</template>
