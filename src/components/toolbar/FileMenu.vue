<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import IconButton from "@/components/ui/IconButton.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import MenuSeparator from "@/components/ui/MenuSeparator.vue";
import PopoverMenu from "@/components/ui/PopoverMenu.vue";
import { commandKey, shiftKey } from "@/components/ui/shortcut-keys";
import { usePersistenceStore } from "@/stores/persistence-store";
import IconChevronDown from "~icons/lucide/chevron-down";
import IconDownload from "~icons/lucide/download";
import IconFilePlus from "~icons/lucide/file-plus";
import IconFolderOpen from "~icons/lucide/folder-open";
import IconSave from "~icons/lucide/save";
import IconSaveAll from "~icons/lucide/save-all";

const { t } = useI18n();
const persistence = usePersistenceStore();
</script>

<template>
  <PopoverMenu>
    <template #trigger="{ trigger }">
      <IconButton v-bind="trigger" :icon="IconChevronDown" :label="t('file.menu')" size="sm" />
    </template>
    <MenuItem :icon="IconFilePlus" @select="persistence.newSheet">{{ t("file.newSheet") }}</MenuItem>
    <MenuItem :icon="IconFolderOpen" :shortcut="`${commandKey}O`" @select="persistence.showOpenDialog">{{ t("file.open") }}</MenuItem>
    <MenuSeparator />
    <MenuItem :icon="IconSave" :shortcut="`${commandKey}S`" @select="persistence.save">{{ t("file.save") }}</MenuItem>
    <MenuItem :icon="IconSaveAll" :shortcut="`${shiftKey}${commandKey}S`" @select="persistence.saveAs">{{ t("file.saveAs") }}</MenuItem>
    <MenuSeparator />
    <MenuItem :icon="IconDownload" @select="persistence.downloadCopy">{{ t("file.download") }}</MenuItem>
  </PopoverMenu>
</template>
