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
import ShapeOutline from "@/components/sheet/ShapeOutline.vue";
import { PX_PER_MM, PX_PER_PT, type Vector } from "@/components/sheet/shape-geometry";
import { boxStyleProperties, colorVariable, elementStyleProperties } from "@/components/sheet/sheet-style";
import { useContentOverflow } from "@/composables/use-content-overflow";
import { stableData, stableRecord } from "@/composables/stable-computed";
import { defaultColorKey, isNamedElement, type SheetElement } from "@/model/elements";
import { HALF_CELLS } from "@/model/shapes";
import { gridAreaOf } from "@/model/layout";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

const props = defineProps<{
  element: SheetElement;
}>();

const { t } = useI18n();
const editor = useEditorStore();
const design = useDesignStore();
const dialogs = useDialogStore();
const script = useScriptStore();
const sheetStore = useSheetStore();

const root = useTemplateRef("root");

const isDesign = computed(() => editor.mode === "design");
const isSelected = computed(() => isDesign.value && design.isSelected(props.element.id));
const errorCount = computed(() => script.errorsOf(props.element.id).length);
const isHidden = computed(() => isDesign.value && script.isHidden(props.element.id));
const isShape = computed(() => props.element.type === "shape");
const isEditing = computed(() => editor.isEditing(props.element.id));
const elementStyle = computed(() => script.elementStyleOf(props.element));
const cellSize = computed(() => sheetStore.sheet.layout.grid.cellSize * PX_PER_MM);

const geometry = computed(() => {
  const { element } = props;
  return element.type === "shape" && element.display === "line" ? design.lineOf(element) : { rect: design.rectOf(element), points: [] };
});

const outline = stableData(() => {
  const { element } = props;
  const style = elementStyle.value;
  const { rect } = geometry.value;
  return {
    kind: element.type === "shape" ? element.display : "rectangle",
    width: rect.w * cellSize.value,
    height: rect.h * cellSize.value,
    strokeWidth: style.borderWidth * PX_PER_PT,
    strokeStyle: style.borderStyle,
    strokeColor: colorVariable(style.borderColor.key),
    radius: style.borderRadius * PX_PER_PT,
    sides: style.borderSides,
    fill: element.type === "shape" && style.boxBackground !== undefined ? colorVariable(style.boxBackground.key) : undefined,
    closed: element.type === "shape" && element.closed,
    arrowStart: style.arrowStart,
    arrowEnd: style.arrowEnd,
    interactive: isDesign.value && element.type === "shape",
  };
});

const linePoints = stableData((): Vector[] =>
  geometry.value.points.map(([x, y]) => ({ x: (x / HALF_CELLS) * cellSize.value, y: (y / HALF_CELLS) * cellSize.value })),
);

const drawsOutline = computed(() => isShape.value || outline.value.strokeWidth > 0);
const framed = computed(() => drawsOutline.value);
const overflowing = useContentOverflow(root, isDesign);

const accessibleName = computed(() => {
  const type = t(`elements.types.${props.element.type}`);
  const name = isNamedElement(props.element) && props.element.name !== "" ? `${type} ${props.element.name}` : type;
  return isHidden.value ? t("sheet.hiddenElement", { name }) : name;
});

const EDITING_LAYER = 2147483640;

const style = stableRecord(() => {
  const { element } = props;
  const style = elementStyle.value;
  return {
    gridArea: gridAreaOf(geometry.value.rect),
    "--element-z": isEditing.value ? EDITING_LAYER : design.layerOf(element),
    ...elementStyleProperties(style, defaultColorKey(element.type)),
    ...boxStyleProperties(style, element.type !== "shape"),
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
      {
        'sheet-element--design': isDesign,
        'sheet-element--framed': framed,
        'sheet-element--selected': isSelected,
        'sheet-element--hidden': isHidden,
        'sheet-element--editing': isEditing,
      },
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
    <div v-if="!isShape" class="sheet-element__content" :inert="isDesign">
      <TextElement v-if="element.type === 'text'" :element="element" />
      <LabelElement v-else-if="element.type === 'label'" :element="element" />
      <TextareaElement v-else-if="element.type === 'textarea'" :element="element" />
      <NumberElement v-else-if="element.type === 'number'" :element="element" />
      <CheckboxElement v-else-if="element.type === 'checkbox'" :element="element" />
      <ChoiceElement v-else-if="element.type === 'choice'" :element="element" />
      <ImageElement v-else-if="element.type === 'image'" :element="element" />
      <ButtonElement v-else-if="element.type === 'button'" :element="element" />
    </div>
    <ShapeOutline v-if="drawsOutline" class="sheet-element__outline" v-bind="outline" :points="linePoints" />
    <ErrorBadge v-if="errorCount > 0" :owner-id="element.id" :count="errorCount" />
    <ElementOverflowBadge v-if="overflowing" />
  </div>
</template>

<style lang="scss" scoped>
// Lines follow the grid: the line height is 1.25 times the font size, rounded up to a multiple of half a cell, so text of
// the default size fills exactly one cell per line and lines of every size sit on the (half) grid. Children inherit the
// computed length, so inline controls and the raw text of the textarea editor keep the same rhythm.
//
// The box style: `--element-fill` fills the box, `--element-radius` rounds it and `--element-padding` moves the content
// inward. The border is drawn by ShapeOutline above the content, inside the box.
.sheet-element {
  position: relative;
  z-index: var(--element-z);
  min-width: 0;
  min-height: 0;
  border-radius: var(--element-radius, 0);
  background-color: var(--element-fill, transparent);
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
    $tint: color-mix(in oklch, var(--color-primary) 6%, transparent);

    outline-color: transparent;
    background-image: linear-gradient($tint, $tint);
    touch-action: none;

    @media (pointer: fine) {
      cursor: move;
    }
  }
}

.sheet-element__content {
  height: 100%;
  padding: var(--element-padding, 0);
}

// A shape is only its drawing: the pointer reaches it on its stroke and fill (ShapeOutline), everywhere else it falls
// through to what lies below.
.sheet-element--shape {
  pointer-events: none;
}

// The textarea being edited shows a ring in the primary color around its box, above its own border.
.sheet-element--editing::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 var(--sheet-frame-width) var(--sheet-primary);
  pointer-events: none;
}

// A hidden element shown with "Show hidden elements" is dimmed; its box and badges stay as they are.
.sheet-element--hidden :is(.sheet-element__content, .sheet-element__outline) {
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
