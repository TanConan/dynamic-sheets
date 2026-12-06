<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import DisclosureButton from "@/components/ui/DisclosureButton.vue";

const props = defineProps<{
  name: string;
  count: number;
  controls: string;
}>();

const expanded = defineModel<boolean>("expanded", { required: true });

const { t } = useI18n();
</script>

<template>
  <DisclosureButton
    v-model:expanded="expanded"
    class="uses-toggle"
    :disabled="count === 0"
    :text="String(count)"
    :label="count === 0 ? t('uses.none') : t('uses.showUses', { name: props.name, count }, count)"
    :controls="count === 0 ? undefined : controls"
  />
</template>

<style lang="scss" scoped>
// The toggle stays usable on phones, above a button covering its row (a disabled one lets the tap through to it).
.uses-toggle:not(:disabled) {
  position: relative;
  z-index: 1;
}
</style>
