<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { elementIcons } from "@/components/sheet/element-icons";
import MenuGroup from "@/components/ui/MenuGroup.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import MenuSeparator from "@/components/ui/MenuSeparator.vue";
import MenuSubmenu from "@/components/ui/MenuSubmenu.vue";
import { useAddElement } from "@/composables/use-add-element";
import { elementTypeGroups, isNamedElement, type ElementType } from "@/model/elements";
import type { Position } from "@/model/layout";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconBringToFront from "~icons/lucide/bring-to-front";
import IconCopy from "~icons/lucide/copy";
import IconFileCog from "~icons/lucide/file-cog";
import IconPlus from "~icons/lucide/plus";
import IconSendToBack from "~icons/lucide/send-to-back";
import IconSlidersHorizontal from "~icons/lucide/sliders-horizontal";
import IconTag from "~icons/lucide/tag";
import IconTrash from "~icons/lucide/trash";

export type DesignMenuTarget = { kind: "selection" } | { kind: "space"; pageId?: string; position?: Position };

const props = defineProps<{
  target: DesignMenuTarget;
}>();

const { t } = useI18n();
const design = useDesignStore();
const dialogs = useDialogStore();
const sheetStore = useSheetStore();
const { addAt, addInView } = useAddElement();

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const commandKey = isMac ? "⌘" : "Ctrl+";
const deleteKey = computed(() => (isMac ? "⌫" : t("design.deleteKey")));

const single = computed(() => design.singleSelection);
const labelTarget = computed(() => (single.value !== undefined && isNamedElement(single.value) ? single.value : undefined));

function configure() {
  if (single.value !== undefined) {
    dialogs.open({ kind: "element", elementId: single.value.id });
  }
}

function addLabel() {
  if (labelTarget.value === undefined) {
    return;
  }
  const before = sheetStore.snapshot();
  const label = design.addLabelFor(labelTarget.value.id);
  if (label !== undefined) {
    dialogs.open({ kind: "element", elementId: label.id }, before);
  }
}

function addElement(type: ElementType) {
  const { target } = props;
  if (target.kind === "space" && target.pageId !== undefined && target.position !== undefined) {
    addAt(type, target.pageId, target.position);
  } else {
    addInView(type);
  }
}
</script>

<template>
  <template v-if="target.kind === 'selection'">
    <MenuItem :icon="IconSlidersHorizontal" :disabled="single === undefined" shortcut="↵" @select="configure">{{ t("design.configure") }}</MenuItem>
    <MenuItem v-if="labelTarget" :icon="IconTag" @select="addLabel">{{ t("design.addLabel") }}</MenuItem>
    <MenuSeparator />
    <MenuItem :icon="IconCopy" :shortcut="`${commandKey}D`" @select="design.duplicateSelection">{{ t("design.duplicate") }}</MenuItem>
    <MenuItem :icon="IconBringToFront" @select="design.bringSelectionToFront">{{ t("design.bringToFront") }}</MenuItem>
    <MenuItem :icon="IconSendToBack" @select="design.sendSelectionToBack">{{ t("design.sendToBack") }}</MenuItem>
    <MenuSeparator />
    <MenuItem :icon="IconTrash" :shortcut="deleteKey" danger @select="design.removeSelection">{{ t("design.delete") }}</MenuItem>
  </template>
  <template v-else>
    <MenuSubmenu :icon="IconPlus" :label="t('design.addElement')">
      <MenuGroup v-for="group in elementTypeGroups" :key="group.kind" :label="t(`elements.groups.${group.kind}`)">
        <MenuItem v-for="type in group.types" :key="type" :icon="elementIcons[type]" @select="addElement(type)">
          {{ t(`elements.types.${type}`) }}
        </MenuItem>
      </MenuGroup>
    </MenuSubmenu>
    <MenuSeparator />
    <MenuItem :icon="IconFileCog" @select="dialogs.open({ kind: 'sheet-settings' })">{{ t("design.sheetSettings") }}</MenuItem>
  </template>
</template>
