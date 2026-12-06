<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { displayIcons } from "@/components/sheet/element-icons";
import ChoiceField from "@/components/ui/ChoiceField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import type { DisplayElement, ElementPatch } from "@/model/elements";
import { DISPLAYS, type Display } from "@/script";
import { useConfigurationStore } from "@/stores/configuration-store";

const props = defineProps<{
  element: DisplayElement;
  iconOnly?: boolean;
}>();

const { t } = useI18n();
const configuration = useConfigurationStore();

const display = computed({
  get: (): Display => props.element.display,
  set: (value: Display) => configuration.updateElement(props.element.id, { display: value } as ElementPatch),
});

const options = computed((): ChoiceOption<Display>[] => {
  const kind = props.element.type;
  const icons: Record<string, ChoiceOption<Display>["icon"]> = displayIcons[kind];
  return (DISPLAYS[kind] as readonly Display[]).map((value) => ({ value, label: t(`displays.${kind}.${value}`), icon: icons[value] }));
});
</script>

<template>
  <ChoiceField v-model="display" :label="t('elementDialog.display')" :options="options" :icon-only="iconOnly" />
</template>
