<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import AppButton from "@/components/ui/AppButton.vue";
import ChoiceField from "@/components/ui/ChoiceField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useElementProperty } from "@/composables/use-element-property";
import { useFieldErrors } from "@/composables/use-field-errors";
import type { ElementOfType } from "@/model/elements";
import type { ImageFit } from "@/script/image-size";
import { useImageStore } from "@/stores/image-store";
import IconImagePlus from "~icons/lucide/image-plus";
import IconMoveDiagonal2 from "~icons/lucide/move-diagonal-2";
import IconScan from "~icons/lucide/scan";
import IconShrink from "~icons/lucide/shrink";

const props = defineProps<{
  element: ElementOfType<"image">;
}>();

const { t } = useI18n();
const images = useImageStore();
const { errors, message } = useFieldErrors(() => props.element.id);

const source = useElementProperty(() => props.element, "source");
const fit = useElementProperty(() => props.element, "fit");

const fitOptions = computed<ChoiceOption<ImageFit>[]>(() => [
  { value: "contain", label: t("elementDialog.fits.contain"), icon: IconShrink },
  { value: "cover", label: t("elementDialog.fits.cover"), icon: IconScan },
  { value: "stretch", label: t("elementDialog.fits.stretch"), icon: IconMoveDiagonal2 },
]);
</script>

<template>
  <div class="image-settings">
    <ScriptField
      v-model="source"
      :label="t('elementDialog.imageSource')"
      :hint="t('elementDialog.imageSourceHint', { example: '#image.portrait' })"
      :error="message(errors.source)"
      data-field="source"
      mode="expression"
      type="image"
    />
    <AppButton class="image-settings__add" :icon="IconImagePlus" @click="images.addForElement(element.id)">{{ t("elementDialog.addImage") }}</AppButton>
  </div>
  <ChoiceField v-model="fit" :label="t('elementDialog.fit')" :options="fitOptions" />
</template>

<style lang="scss" scoped>
.image-settings {
  @include flex(column, flex-start, stretch, var(--space-sm));
}

.image-settings__add {
  align-self: flex-start;
}
</style>
