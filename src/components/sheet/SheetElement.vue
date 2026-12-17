<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import ErrorBadge from "@/components/sheet/ErrorBadge.vue";
import ElementOverflowBadge from "@/components/sheet/ElementOverflowBadge.vue";
import ButtonElement from "@/components/sheet/elements/ButtonElement.vue";
import CheckboxElement from "@/components/sheet/elements/CheckboxElement.vue";
import LabelElement from "@/components/sheet/elements/LabelElement.vue";
import ChoiceElement from "@/components/sheet/elements/ChoiceElement.vue";
import ImageElement from "@/components/sheet/elements/ImageElement.vue";
import NumberElement from "@/components/sheet/elements/NumberElement.vue";
import TextareaElement from "@/components/sheet/elements/TextareaElement.vue";
import TextElement from "@/components/sheet/elements/TextElement.vue";
import { useContentOverflow } from "@/composables/use-content-overflow";
import { stableRecord } from "@/composables/stable-computed";
import { elementStyleProperties } from "@/components/sheet/sheet-style";
import { defaultColorKey, isNamedElement, type SheetElement } from "@/model/elements";
import { gridAreaOf } from "@/model/layout";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";

const props = defineProps<{
  element: SheetElement;
}>();

const { t } = useI18n();
const editor = useEditorStore();
const design = useDesignStore();
const dialogs = useDialogStore();
const script = useScriptStore();

const root = useTemplateRef("root");

const isDesign = computed(() => editor.mode === "design");
const isSelected = computed(() => isDesign.value && design.isSelected(props.element.id));
const errorCount = computed(() => script.errorsOf(props.element.id).length);
const isHidden = computed(() => isDesign.value && script.isHidden(props.element.id));
const framed = computed(() => {
  const { element } = props;
  return element.type === "textarea" || element.type === "number" || (element.type === "choice" && element.display !== "radio");
});
const overflowing = useContentOverflow(root, isDesign);

const accessibleName = computed(() => {
  const type = t(`elements.types.${props.element.type}`);
  const name = isNamedElement(props.element) && props.element.name !== "" ? `${type} ${props.element.name}` : type;
  return isHidden.value ? t("sheet.hiddenElement", { name }) : name;
});

const EDITING_LAYER = 2147483640;

const style = stableRecord(() => {
  const { element } = props;
  const rect = design.rectOf(element);
  return {
    gridArea: gridAreaOf(rect),
    "--element-z": editor.isEditing(element.id) ? EDITING_LAYER : design.layerOf(element),
    ...elementStyleProperties(script.elementStyleOf(element), defaultColorKey(element.type)),
  };
});

function selectOnKeyboardFocus(event: FocusEvent) {
  const node = event.currentTarget;
  if (isDesign.value && node instanceof HTMLElement && event.target === node && node.matches(":focus-visible") && !design.isSelected(props.element.id)) {
    design.pick(props.element.id);
  }
}

function configure() {
  const current = dialogs.current;
  const alreadyOpen = current?.kind === "element" && current.elementId === props.element.id;
  if (isDesign.value && !alreadyOpen) {
    dialogs.open({ kind: "element", elementId: props.element.id });
  }
}
</script>

<template>
  <div
    ref="root"
    class="sheet-element"
    :class="[
      `sheet-element--${element.type}`,
      { 'sheet-element--design': isDesign, 'sheet-element--framed': framed, 'sheet-element--selected': isSelected, 'sheet-element--hidden': isHidden },
    ]"
    :style="style"
    :data-element-id="element.id"
    :data-highlight-key="element.id"
    :tabindex="isDesign ? 0 : undefined"
    :role="isDesign ? 'option' : undefined"
    :aria-selected="isDesign ? isSelected : undefined"
    :aria-label="isDesign ? accessibleName : undefined"
    @focus="selectOnKeyboardFocus"
    @dblclick="configure"
  >
    <div class="sheet-element__content" :inert="isDesign">
      <TextElement v-if="element.type === 'text'" :element="element" />
      <LabelElement v-else-if="element.type === 'label'" :element="element" />
      <TextareaElement v-else-if="element.type === 'textarea'" :element="element" />
      <NumberElement v-else-if="element.type === 'number'" :element="element" />
      <CheckboxElement v-else-if="element.type === 'checkbox'" :element="element" />
      <ChoiceElement v-else-if="element.type === 'choice'" :element="element" />
      <ImageElement v-else-if="element.type === 'image'" :element="element" />
      <ButtonElement v-else-if="element.type === 'button'" :element="element" />
    </div>
    <ErrorBadge v-if="errorCount > 0" :owner-id="element.id" :count="errorCount" />
    <ElementOverflowBadge v-if="overflowing" />
  </div>
</template>

<style lang="scss" scoped>
// Lines follow the grid: the line height is 1.25 times the font size, rounded up to a multiple of half a cell, so text of
// the default size fills exactly one cell per line and lines of every size sit on the (half) grid. Children inherit the
// computed length, so inline controls and the raw text of the textarea editor keep the same rhythm.
.sheet-element {
  position: relative;
  z-index: var(--element-z);
  min-width: 0;
  min-height: 0;
  line-height: round(up, 1.25em, calc(var(--cell-size) / 2));

  // An element with an open dropdown list is raised like the edited textarea, so the list is never covered.
  &:has([role="combobox"][aria-expanded="true"]) {
    z-index: 2147483640;
  }

  // In design mode every element shows its box, so empty elements can be found and grabbed. The dashed box lies inside
  // the element's grid area. Elements with a frame of their own already show their box and only get the outline on
  // hover.
  &--design {
    $outline-width: screen-px(1px);

    outline: $outline-width dashed color-mix(in oklch, var(--sheet-ink) 30%, transparent);
    outline-offset: calc(-1 * #{$outline-width});

    &.sheet-element--framed {
      outline-color: transparent;
    }

    &:not(.sheet-element--selected):hover {
      outline-color: color-mix(in oklch, var(--color-primary) 60%, transparent);
    }

    &:focus-visible {
      outline: screen-px(2px) solid var(--color-focus-ring);
      outline-offset: screen-px(2px);
    }
  }

  // Selected elements can be dragged with a finger, so they must not start native panning. The selection outline
  // itself is drawn by SelectionFrame above all elements.
  &--selected {
    outline-color: transparent;
    background: color-mix(in oklch, var(--color-primary) 6%, transparent);
    touch-action: none;

    @media (pointer: fine) {
      cursor: move;
    }
  }
}

.sheet-element__content {
  height: 100%;
}

// A hidden element shown with "Show hidden elements" is dimmed; its box and badges stay as they are.
.sheet-element--hidden .sheet-element__content {
  opacity: 0.35;
}

// Move the badges of a selected element away from the corner handles, so both stay visible and clickable. The badges
// are scaled back to their size on screen first, so the offsets are screen pixels at every zoom level.
.sheet-element--selected {
  :deep(.error-badge) {
    --badge-offset-x: calc(100% + 6px);
    --badge-offset-y: calc(-100% - 6px);
  }

  :deep(.element-overflow-badge) {
    --badge-offset-x: calc(100% + 6px);
    --badge-offset-y: calc(100% + 6px);
  }
}
</style>
