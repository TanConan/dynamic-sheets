<script lang="ts" setup>
import type { FlowMeta } from "@/components/sheet/rendered-parts";
import RichInline from "@/components/sheet/RichInline.vue";
import RichTable from "@/components/sheet/RichTable.vue";
import { colorVariable, cornerRadiusValue, styleProperties } from "@/components/sheet/sheet-style";
import SheetIcon from "@/components/sheet/SheetIcon.vue";
import { BORDER_SIDES, type FlowItem, type ValueStyle } from "@/script";

defineProps<{
  items: readonly FlowItem<FlowMeta>[];
  design?: boolean;
}>();

function blockStyle(style: ValueStyle, minimumIndent = 0): Record<string, string> {
  const borderWidth = style.borderWidth ?? 0;
  const sides = style.borderSides ?? BORDER_SIDES;
  return {
    ...styleProperties(style),
    "--rich-flow-indent": String(Math.max(minimumIndent, style.indent ?? 0)),
    "--rich-flow-padding": `${style.padding ?? 0}pt`,
    "--rich-flow-fill": style.boxBackground === undefined ? "transparent" : colorVariable(style.boxBackground.key),
    "--rich-flow-radius": cornerRadiusValue(style.borderRadius ?? 0, sides),
    "--rich-flow-border-width": BORDER_SIDES.map((side) => (sides.includes(side) ? `${borderWidth}pt` : "0")).join(" "),
    "--rich-flow-border-style": borderWidth === 0 ? "none" : (style.borderStyle ?? "solid"),
    "--rich-flow-border-color": colorVariable(style.borderColor?.key ?? "border"),
  };
}

function sourceAttributes(meta: FlowMeta) {
  return meta.kind === "value" && meta.source !== undefined ? { "data-source-start": meta.source.start, "data-source-end": meta.source.end } : {};
}
</script>

<template>
  <div class="rich-flow">
    <template v-for="(item, index) in items" :key="index">
      <div v-if="item.kind === 'line'" class="rich-flow__line">
        <span class="rich-flow__text"><RichInline :nodes="item.content" :design="design" /></span>
      </div>
      <div
        v-else-if="item.kind === 'block'"
        class="rich-flow__block"
        :class="{ 'rich-flow__block--sized': item.style.fontSize !== undefined }"
        :style="blockStyle(item.style)"
        v-bind="sourceAttributes(item.meta)"
      >
        <RichFlow :items="item.children" :design="design" />
      </div>
      <component :is="item.ordered ? 'ol' : 'ul'" v-else-if="item.kind === 'list'" class="rich-flow__list">
        <li
          v-for="(listItem, itemIndex) in item.items"
          :key="itemIndex"
          class="rich-flow__block rich-flow__item"
          :class="{ 'rich-flow__block--sized': listItem.style.fontSize !== undefined }"
          :style="blockStyle(listItem.style, 1)"
          v-bind="sourceAttributes(listItem.meta)"
        >
          <span class="rich-flow__marker" aria-hidden="true">
            <template v-if="listItem.marker.kind === 'text'">{{ listItem.marker.text }}</template>
            <SheetIcon v-else :icon-key="listItem.marker.key" />
          </span>
          <RichFlow :items="listItem.children" :design="design" />
        </li>
      </component>
      <div v-else class="rich-flow__embed" :style="styleProperties(item.style)">
        <RichTable v-if="item.meta.kind === 'reference' && item.meta.reference.tab === 'table'" :table-key="item.meta.reference.key" :design="design" />
      </div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
// Text with blocks: lines of running text, block styles (`block: true`) on lines of their own and runs of list items.
// A block starts at its indent (whole grid cells, about 1.4em outside the sheet) and may have a box: horizontal padding,
// a fill, rounded corners and a border on some of its sides. The border is drawn above the box without taking space,
// so blocks keep to the grid lines like the text around them. An empty block is one line high.
.rich-flow {
  display: block;
}

.rich-flow__text {
  @include sheet-marker;
}

.rich-flow__block {
  position: relative;
  min-height: 1lh;
  margin-inline-start: calc(var(--rich-flow-indent, 0) * var(--cell-size, 1.4em));
  padding-inline: var(--rich-flow-padding, 0);
  border-radius: var(--rich-flow-radius, 0);
  background-color: var(--rich-flow-fill, transparent);

  &::before {
    position: absolute;
    inset: 0;
    border-width: var(--rich-flow-border-width, 0);
    border-style: var(--rich-flow-border-style, none);
    border-color: var(--rich-flow-border-color, transparent);
    border-radius: inherit;
    content: "";
    pointer-events: none;
  }
}

// A block with its own font size gets the line height of the sheet for that size (see SheetElement).
.rich-flow__block--sized {
  line-height: round(up, 1.25em, calc(var(--cell-size) / 2));
}

.rich-flow__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

// The marker of a list item hangs in the last cell of its indent, right before the box, so wrapped lines align with the
// text and not with the marker.
.rich-flow__marker {
  position: absolute;
  inset-inline-end: 100%;
  padding-inline-end: 0.35em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
