<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ScriptField from "@/components/dialogs/element/ScriptField.vue";
import StyleFields from "@/components/dialogs/element/StyleFields.vue";
import FieldGroup from "@/components/ui/FieldGroup.vue";
import { useElementProperty } from "@/composables/use-element-property";
import { useFieldErrors } from "@/composables/use-field-errors";
import type { StyleDefaults } from "@/composables/use-style-fields";
import { appliedStyleProperties, defaultBackgroundKey, defaultColorKey, elementStyleDefaults, type SheetElement } from "@/model/elements";
import { parseStyleSource, referenceValue } from "@/script";
import { useScriptStore } from "@/stores/script-store";

const GROUPS = ["named", "text", "box", "block"] as const;

const props = defineProps<{
  element: SheetElement;
}>();

const { t } = useI18n();
const script = useScriptStore();
const { errors, message } = useFieldErrors(() => props.element.id);

const style = useElementProperty(() => props.element, "style");

const defaults = computed((): StyleDefaults => {
  const colorKey = defaultColorKey(props.element.type);
  const backgroundKey = defaultBackgroundKey(props.element.type);
  const references = parseStyleSource(props.element.style)?.references ?? [];
  return {
    ...elementStyleDefaults(props.element),
    ...(colorKey === undefined ? {} : { color: referenceValue("color", colorKey) }),
    ...(backgroundKey === undefined ? {} : { background: referenceValue("color", backgroundKey) }),
    ...script.namedStylesOf(references),
  };
});

const properties = computed(() => appliedStyleProperties(props.element));
</script>

<template>
  <div class="style-settings">
    <StyleFields v-model:source="style" :defaults="defaults" :properties="properties" :groups="GROUPS" />
    <FieldGroup>
      <ScriptField
        v-model="style"
        :label="t('elementDialog.styleExpression')"
        :hint="t('elementDialog.styleHint', { example: '{color: #color.red}' })"
        :error="message(errors.style)"
        data-field="style"
        mode="expression"
        type="map"
        style-place="element"
      />
    </FieldGroup>
  </div>
</template>

<style lang="scss" scoped>
.style-settings {
  @include flex(column, flex-start, stretch, var(--space-xl));
}
</style>
