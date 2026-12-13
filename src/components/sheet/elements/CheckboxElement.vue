<script lang="ts" setup>
import { computed } from "vue";

import { controlId } from "@/components/sheet/sheet-ids";
import SheetCheckbox from "@/components/ui/SheetCheckbox.vue";
import { useElementLabels } from "@/composables/use-element-labels";
import type { ElementOfType } from "@/model/elements";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  element: ElementOfType<"checkbox">;
}>();

const editor = useEditorStore();
const script = useScriptStore();
const { fallbackName } = useElementLabels(() => props.element);

const checked = computed(() => script.valueOf(props.element.id) === true);
</script>

<template>
  <div class="checkbox-element">
    <SheetCheckbox
      :id="controlId(element.id)"
      class="checkbox-element__box"
      :checked="checked"
      :display="element.display"
      :aria-label="fallbackName"
      :disabled="script.isDisabled(element.id)"
      @change="editor.setValue(element.id, $event)"
    />
  </div>
</template>

<style lang="scss" scoped>
.checkbox-element {
  @include flex(row, center, center);
  height: 100%;
  container-type: size;
}

.checkbox-element__box {
  --sheet-checkbox-size: 80cqmin;
}
</style>
