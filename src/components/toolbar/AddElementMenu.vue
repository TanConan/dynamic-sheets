<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import { elementIcons } from "@/components/sheet/element-icons";
import AppButton from "@/components/ui/AppButton.vue";
import MenuGroup from "@/components/ui/MenuGroup.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import PopoverMenu from "@/components/ui/PopoverMenu.vue";
import { useAddElement } from "@/composables/use-add-element";
import { elementTypeGroups } from "@/model/elements";
import IconPlus from "~icons/lucide/plus";

const { t } = useI18n();
const { addInView } = useAddElement();
</script>

<template>
  <PopoverMenu>
    <template #trigger="{ trigger }">
      <AppButton v-bind="trigger" class="add-element-menu__button" variant="primary" :icon="IconPlus">
        <span class="add-element-menu__text">{{ t("toolbar.add") }}</span>
      </AppButton>
    </template>
    <MenuGroup v-for="group in elementTypeGroups" :key="group.kind" :label="t(`elements.groups.${group.kind}`)">
      <MenuItem v-for="type in group.types" :key="type" :icon="elementIcons[type]" @select="addInView(type)">
        {{ t(`elements.types.${type}`) }}
      </MenuItem>
    </MenuGroup>
  </PopoverMenu>
</template>

<style lang="scss" scoped>
// Phones only show the plus icon, so the mode switch and the actions fit into one row.
.add-element-menu__button {
  padding-inline: var(--space-sm);

  @include respond-to(xs) {
    padding-inline: var(--space-md);
  }
}

.add-element-menu__text {
  @include visually-hidden;

  @include respond-to(xs) {
    position: static;
    width: auto;
    height: auto;
    overflow: visible;
    clip-path: none;
  }
}
</style>
