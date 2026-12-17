<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ElementTypeMenuGroups from "@/components/sheet/ElementTypeMenuGroups.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import MenuSeparator from "@/components/ui/MenuSeparator.vue";
import MenuSubmenu from "@/components/ui/MenuSubmenu.vue";
import { commandKey, isApplePlatform, shiftKey } from "@/components/ui/shortcut-keys";
import { useAddElement } from "@/composables/use-add-element";
import { useElementClipboard } from "@/composables/use-element-clipboard";
import { isNamedElement, type NewElement } from "@/model/elements";
import { useDesignStore, type PageCell } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useGroupStore } from "@/stores/group-store";
import { MIN_LINE_POINTS } from "@/model/shapes";
import { parseStyleSource } from "@/script";
import { useSheetStore } from "@/stores/sheet-store";
import IconBringToFront from "~icons/lucide/bring-to-front";
import IconClipboardPaste from "~icons/lucide/clipboard-paste";
import IconCopy from "~icons/lucide/copy";
import IconCopyPlus from "~icons/lucide/copy-plus";
import IconFileCog from "~icons/lucide/file-cog";
import IconFolderMinus from "~icons/lucide/folder-minus";
import IconFolderPlus from "~icons/lucide/folder-plus";
import IconGroup from "~icons/lucide/group";
import IconPaintbrush from "~icons/lucide/paintbrush";
import IconPencil from "~icons/lucide/pencil";
import IconPlus from "~icons/lucide/plus";
import IconScissors from "~icons/lucide/scissors";
import IconSendToBack from "~icons/lucide/send-to-back";
import IconSlidersHorizontal from "~icons/lucide/sliders-horizontal";
import IconTag from "~icons/lucide/tag";
import IconTrash from "~icons/lucide/trash";
import IconUngroup from "~icons/lucide/ungroup";

export type DesignMenuTarget = { kind: "selection" } | { kind: "space"; cell?: PageCell } | { kind: "point"; elementId: string; index: number };

const props = defineProps<{
  target: DesignMenuTarget;
}>();

const { t } = useI18n();
const design = useDesignStore();
const dialogs = useDialogStore();
const groups = useGroupStore();
const sheetStore = useSheetStore();
const { addAt, addInView, addLabelFor } = useAddElement();
const clipboard = useElementClipboard();

const deleteKey = computed(() => (isApplePlatform ? "⌫" : t("design.deleteKey")));

const single = computed(() => design.singleSelection);
const labelTarget = computed(() => (single.value !== undefined && isNamedElement(single.value) ? single.value : undefined));

function configure() {
  if (single.value !== undefined) {
    dialogs.open({ kind: "element", elementId: single.value.id });
  }
}

function addLabel() {
  if (labelTarget.value !== undefined) {
    addLabelFor(labelTarget.value.id);
  }
}

const selectedGroup = computed(() => (design.selectedGroupId === undefined ? undefined : sheetStore.findGroupById(design.selectedGroupId)));
const isAnonymousGroupSelected = computed(() => design.selectedGroupId !== undefined && selectedGroup.value === undefined);
const joinableGroups = computed(() => design.offeredGroups.filter((group) => !design.selectedElements.every((element) => element.group === group.id)));

function editGroup() {
  if (design.selectedGroupId !== undefined) {
    groups.editById(design.selectedGroupId);
  }
}

const NO_STYLE = "";

const selectedNamedStyle = computed(() => {
  const bases = new Set(design.selectedElements.map((element) => (element.style.trim() === "" ? NO_STYLE : parseStyleSource(element.style)?.base)));
  const [base] = bases;
  return bases.size === 1 ? base : undefined;
});

function setNamedStyle(key: string) {
  design.setSelectionNamedStyle(key === NO_STYLE ? undefined : key);
}

const clickedCell = computed(() => (props.target.kind === "space" ? props.target.cell : undefined));

const removablePoint = computed(() => {
  const { target } = props;
  if (target.kind !== "point") {
    return undefined;
  }
  const element = sheetStore.findElement(target.elementId);
  return element?.type === "shape" && element.points.length > MIN_LINE_POINTS ? target : undefined;
});

function removePoint() {
  if (removablePoint.value !== undefined) {
    design.removeLinePoint(removablePoint.value.elementId, removablePoint.value.index);
  }
}

function paste() {
  void clipboard.pasteFromClipboard(clickedCell.value === undefined ? undefined : { kind: "cell", ...clickedCell.value });
}

function addElement(entry: NewElement) {
  if (clickedCell.value === undefined) {
    addInView(entry);
  } else {
    addAt(entry, clickedCell.value);
  }
}
</script>

<template>
  <template v-if="target.kind === 'selection'">
    <MenuItem :icon="IconSlidersHorizontal" :disabled="single === undefined" shortcut="↵" @select="configure">{{ t("design.configure") }}</MenuItem>
    <MenuItem v-if="labelTarget" :icon="IconTag" @select="addLabel">{{ t("design.addLabel") }}</MenuItem>
    <MenuSeparator />
    <MenuItem v-if="design.selectedGroupIds.length > 0" :icon="IconUngroup" :shortcut="`${shiftKey}${commandKey}G`" @select="design.ungroupSelection">
      {{ t("design.ungroup") }}
    </MenuItem>
    <MenuItem v-else :icon="IconGroup" :shortcut="`${commandKey}G`" :disabled="!design.canGroup" @select="design.groupSelection">
      {{ t("design.group") }}
    </MenuItem>
    <MenuItem v-if="isAnonymousGroupSelected" :icon="IconPencil" @select="editGroup">{{ t("design.nameGroup") }}</MenuItem>
    <MenuItem v-else-if="selectedGroup" :icon="IconPencil" @select="editGroup">{{ t("design.editGroup") }}</MenuItem>
    <MenuSubmenu v-if="joinableGroups.length > 0" :icon="IconFolderPlus" :label="t('design.addToGroup')">
      <MenuItem v-for="group in joinableGroups" :key="group.id" @select="design.addSelectionToGroup(group.id)">
        <code>{{ group.key }}</code>
      </MenuItem>
    </MenuSubmenu>
    <MenuItem
      v-if="design.groupedSelection.length > 0 && design.selectedGroupIds.length === 0"
      :icon="IconFolderMinus"
      @select="design.removeSelectionFromGroup"
    >
      {{ t("design.removeFromGroup") }}
    </MenuItem>
    <MenuSubmenu v-if="sheetStore.styles.length > 0" :icon="IconPaintbrush" :label="t('design.namedStyle')">
      <MenuItem
        v-for="key in [NO_STYLE, ...sheetStore.styles.map((style) => style.key)]"
        :key="key"
        :checked="selectedNamedStyle === key"
        @select="setNamedStyle(key)"
      >
        <span v-if="key === NO_STYLE">{{ t("design.noNamedStyle") }}</span>
        <code v-else>{{ key }}</code>
      </MenuItem>
    </MenuSubmenu>
    <MenuSeparator />
    <MenuItem :icon="IconScissors" :shortcut="`${commandKey}X`" @select="clipboard.cutSelection">{{ t("design.cut") }}</MenuItem>
    <MenuItem :icon="IconCopy" :shortcut="`${commandKey}C`" @select="clipboard.copySelection">{{ t("design.copy") }}</MenuItem>
    <MenuItem :icon="IconCopyPlus" :shortcut="`${commandKey}D`" @select="design.duplicateSelection">{{ t("design.duplicate") }}</MenuItem>
    <MenuSeparator />
    <MenuItem :icon="IconBringToFront" @select="design.bringSelectionToFront">{{ t("design.bringToFront") }}</MenuItem>
    <MenuItem :icon="IconSendToBack" @select="design.sendSelectionToBack">{{ t("design.sendToBack") }}</MenuItem>
    <MenuSeparator />
    <MenuItem :icon="IconTrash" :shortcut="deleteKey" danger @select="design.removeSelection">{{ t("design.delete") }}</MenuItem>
  </template>
  <template v-else-if="target.kind === 'point'">
    <MenuItem :icon="IconTrash" :shortcut="deleteKey" :disabled="removablePoint === undefined" danger @select="removePoint">
      {{ t("design.removePoint") }}
    </MenuItem>
  </template>
  <template v-else>
    <MenuSubmenu :icon="IconPlus" :label="t('design.addElement')">
      <ElementTypeMenuGroups @select="addElement" />
    </MenuSubmenu>
    <MenuItem :icon="IconClipboardPaste" :shortcut="`${commandKey}V`" @select="paste">{{ t("design.paste") }}</MenuItem>
    <MenuSeparator />
    <MenuItem :icon="IconFileCog" @select="dialogs.open({ kind: 'settings', tab: 'page' })">{{ t("design.sheetSettings") }}</MenuItem>
  </template>
</template>
