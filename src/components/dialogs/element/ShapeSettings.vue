<script lang="ts" setup>
import { useI18n } from "vue-i18n";

import DisplayField from "@/components/dialogs/element/DisplayField.vue";
import CheckboxField from "@/components/ui/CheckboxField.vue";
import { useElementProperty } from "@/composables/use-element-property";
import type { ShapeElement } from "@/model/elements";

const props = defineProps<{
  element: ShapeElement;
}>();

const { t } = useI18n();

const closed = useElementProperty(() => props.element, "closed");
</script>

<template>
  <div class="shape-settings">
    <DisplayField :element="element" />
    <CheckboxField
      v-if="element.display === 'line'"
      v-model="closed"
      variant="switch"
      :label="t('shapeSettings.closed')"
      :hint="t('shapeSettings.closedHint')"
    />
    <p v-if="element.display === 'line'" class="shape-settings__note">{{ t("shapeSettings.pointsHint") }}</p>
  </div>
</template>

<style lang="scss" scoped>
.shape-settings {
  @include flex(column, flex-start, stretch, var(--space-md));
}

.shape-settings__note {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
</style>
