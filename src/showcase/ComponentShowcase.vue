<script lang="ts" setup>
import { computed, ref, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import ColorField from "@/components/ui/ColorField.vue";
import ContextMenu from "@/components/ui/ContextMenu.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import IconButton from "@/components/ui/IconButton.vue";
import MenuItem from "@/components/ui/MenuItem.vue";
import MenuSeparator from "@/components/ui/MenuSeparator.vue";
import MenuSubmenu from "@/components/ui/MenuSubmenu.vue";
import NumberField from "@/components/ui/NumberField.vue";
import PopoverMenu from "@/components/ui/PopoverMenu.vue";
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import SelectField from "@/components/ui/SelectField.vue";
import TextField from "@/components/ui/TextField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useContextMenuTrigger } from "@/composables/use-context-menu-trigger";
import { isValidIdentifier } from "@/script";
import IconAlignCenter from "~icons/lucide/align-center";
import IconAlignLeft from "~icons/lucide/align-left";
import IconAlignRight from "~icons/lucide/align-right";
import IconArrowDownToLine from "~icons/lucide/arrow-down-to-line";
import IconArrowUpToLine from "~icons/lucide/arrow-up-to-line";
import IconCopy from "~icons/lucide/copy";
import IconEllipsisVertical from "~icons/lucide/ellipsis-vertical";
import IconLayers from "~icons/lucide/layers";
import IconPencilRuler from "~icons/lucide/pencil-ruler";
import IconPlus from "~icons/lucide/plus";
import IconRedo from "~icons/lucide/redo-2";
import IconTrash from "~icons/lucide/trash-2";
import IconUndo from "~icons/lucide/undo-2";
import IconUserPen from "~icons/lucide/user-pen";

type Mode = "design" | "fill";
type Alignment = "start" | "center" | "end";

const { t } = useI18n();

const mode = ref<Mode>("design");
const alignment = ref<Alignment>("start");
const dialogOpen = ref(false);
const lastAction = ref<string>();

const name = ref("quantity");
const content = ref("Total: ${price * quantity}");
const fontSize = ref(10);
const color = ref("#4f46e5");
const bold = ref(false);
const visible = ref(true);

const nameError = computed(() => (isValidIdentifier(name.value) ? undefined : t("showcase.nameError")));

const modeOptions = computed<ChoiceOption<Mode>[]>(() => [
  { value: "design", label: t("showcase.design"), icon: IconPencilRuler },
  { value: "fill", label: t("showcase.fill"), icon: IconUserPen },
]);

const alignmentOptions = computed<ChoiceOption<Alignment>[]>(() => [
  { value: "start", label: t("showcase.start"), icon: IconAlignLeft },
  { value: "center", label: t("showcase.center"), icon: IconAlignCenter },
  { value: "end", label: t("showcase.end"), icon: IconAlignRight },
]);

const contextArea = useTemplateRef("contextArea");
const contextMenu = useTemplateRef("contextMenu");

useContextMenuTrigger(contextArea, (request) => contextMenu.value?.openAt(request));

function perform(action: string) {
  lastAction.value = action;
}
</script>

<template>
  <main class="showcase">
    <h1 class="showcase__title">{{ t("showcase.title") }}</h1>

    <section class="showcase__section">
      <h2 class="showcase__heading">{{ t("showcase.buttons") }}</h2>
      <div class="showcase__row">
        <AppButton variant="primary" :icon="IconPlus">{{ t("showcase.primary") }}</AppButton>
        <AppButton>{{ t("showcase.secondary") }}</AppButton>
        <AppButton variant="ghost">{{ t("showcase.ghost") }}</AppButton>
        <AppButton variant="danger" :icon="IconTrash">{{ t("showcase.danger") }}</AppButton>
      </div>
      <div class="showcase__row">
        <IconButton :icon="IconUndo" :label="t('showcase.undo')" />
        <IconButton :icon="IconRedo" :label="t('showcase.redo')" disabled />
        <IconButton :icon="IconPlus" :label="t('showcase.add')" variant="primary" />
        <IconButton :icon="IconLayers" :label="t('showcase.arrange')" :pressed="true" />
        <IconButton :icon="IconTrash" :label="t('showcase.delete')" variant="danger" size="sm" />
      </div>
      <div class="showcase__row">
        <SegmentedControl v-model="mode" :label="t('showcase.mode')" :options="modeOptions" />
        <SegmentedControl v-model="alignment" :label="t('showcase.alignment')" :options="alignmentOptions" icon-only />
      </div>
    </section>

    <section class="showcase__section">
      <h2 class="showcase__heading">{{ t("showcase.menus") }}</h2>
      <div class="showcase__row">
        <PopoverMenu>
          <template #trigger="{ trigger }">
            <IconButton v-bind="trigger" :icon="IconEllipsisVertical" :label="t('showcase.openMenu')" variant="secondary" />
          </template>
          <MenuItem :icon="IconCopy" shortcut="Ctrl+D" @select="perform(t('showcase.duplicate'))">{{ t("showcase.duplicate") }}</MenuItem>
          <MenuSubmenu :icon="IconLayers" :label="t('showcase.arrange')">
            <MenuItem :icon="IconArrowUpToLine" @select="perform(t('showcase.bringToFront'))">{{ t("showcase.bringToFront") }}</MenuItem>
            <MenuItem :icon="IconArrowDownToLine" @select="perform(t('showcase.sendToBack'))">{{ t("showcase.sendToBack") }}</MenuItem>
          </MenuSubmenu>
          <MenuSeparator />
          <MenuItem :icon="IconTrash" shortcut="Del" danger @select="perform(t('showcase.delete'))">{{ t("showcase.delete") }}</MenuItem>
        </PopoverMenu>
        <p class="showcase__muted">{{ t("showcase.lastAction", { action: lastAction ?? t("showcase.noAction") }) }}</p>
      </div>

      <div ref="contextArea" class="showcase__context-area">{{ t("showcase.contextArea") }}</div>
      <ContextMenu ref="contextMenu">
        <MenuItem :icon="IconCopy" @select="perform(t('showcase.duplicate'))">{{ t("showcase.duplicate") }}</MenuItem>
        <MenuSubmenu :icon="IconLayers" :label="t('showcase.arrange')">
          <MenuItem :icon="IconArrowUpToLine" @select="perform(t('showcase.bringToFront'))">{{ t("showcase.bringToFront") }}</MenuItem>
          <MenuItem :icon="IconArrowDownToLine" @select="perform(t('showcase.sendToBack'))">{{ t("showcase.sendToBack") }}</MenuItem>
        </MenuSubmenu>
        <MenuSeparator />
        <MenuItem :icon="IconTrash" danger @select="perform(t('showcase.delete'))">{{ t("showcase.delete") }}</MenuItem>
      </ContextMenu>
    </section>

    <section class="showcase__section">
      <h2 class="showcase__heading">{{ t("showcase.dialogs") }}</h2>
      <div class="showcase__row">
        <AppButton @click="dialogOpen = true">{{ t("showcase.openDialog") }}</AppButton>
      </div>
    </section>

    <AppDialog v-model:open="dialogOpen" :title="t('showcase.dialogTitle')">
      <div class="showcase__form">
        <FieldGroup :legend="t('showcase.general')">
          <TextField v-model="name" :label="t('showcase.name')" :hint="t('showcase.nameHint')" :error="nameError" code />
          <TextField v-model="content" :label="t('showcase.content')" multiline code />
        </FieldGroup>
        <FieldGroup :legend="t('showcase.alignment')" :columns="2">
          <NumberField v-model="fontSize" :label="t('showcase.fontSize')" :min="4" :max="72" unit="pt" />
          <SelectField v-model="alignment" :label="t('showcase.alignment')" :options="alignmentOptions" />
          <ColorField v-model="color" :label="t('showcase.color')" />
          <CheckboxField v-model="bold" :label="t('showcase.bold')" />
        </FieldGroup>
        <CheckboxField v-model="visible" :label="t('showcase.visible')" :hint="t('showcase.visibleHint')" variant="switch" />
      </div>

      <template #footer>
        <AppButton @click="dialogOpen = false">{{ t("common.cancel") }}</AppButton>
        <AppButton variant="primary" :disabled="nameError !== undefined" @click="dialogOpen = false">{{ t("common.save") }}</AppButton>
      </template>
    </AppDialog>
  </main>
</template>

<style lang="scss" scoped>
.showcase {
  @include flex(column, flex-start, stretch, var(--space-xl));
  max-width: 56rem;
  margin: 0 auto;
  padding: var(--space-lg) var(--space-md);
}

.showcase__title {
  font-size: var(--font-size-xl);
}

.showcase__section {
  @include flex(column, flex-start, stretch, var(--space-md));
}

.showcase__heading {
  font-size: var(--font-size-lg);
}

.showcase__row {
  @include flex(row, flex-start, center, var(--space-sm));
  flex-wrap: wrap;
}

.showcase__muted {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.showcase__context-area {
  @include flex(row, center, center);
  min-height: 8rem;
  padding: var(--space-md);
  border: 2px dashed var(--color-border-strong);
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  text-align: center;
  user-select: none;
  -webkit-touch-callout: none;
}

.showcase__form {
  @include flex(column, flex-start, stretch, var(--space-lg));
}
</style>
