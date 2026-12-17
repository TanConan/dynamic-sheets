<script lang="ts" setup>
import { computed, shallowRef, useId, watch } from "vue";
import { useI18n } from "vue-i18n";

import { newElementIcon } from "@/components/sheet/element-icons";
import ErrorBadge from "@/components/sheet/ErrorBadge.vue";
import ProblemsPanel from "@/components/sheet/ProblemsPanel.vue";
import type { SelectionCaption } from "@/components/sheet/selection-caption";
import LinePointHandles from "@/components/sheet/LinePointHandles.vue";
import SelectionFrame from "@/components/sheet/SelectionFrame.vue";
import SheetElement from "@/components/sheet/SheetElement.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { isNamedElement, type SheetElement as Element } from "@/model/elements";
import { boundingRect, gridAreaOf, type Position } from "@/model/layout";
import type { Page } from "@/model/sheet";
import { useDesignStore } from "@/stores/design-store";
import { useEditorStore } from "@/stores/editor-store";
import { useGroupStore } from "@/stores/group-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconGroup from "~icons/lucide/group";
import IconLocate from "~icons/lucide/locate";

const props = defineProps<{
  page: Page;
  number: number;
}>();

const { t } = useI18n();
const sheetStore = useSheetStore();
const editor = useEditorStore();
const design = useDesignStore();

const nameId = useId();
const fallbackName = computed(() => t("sheet.page", { number: props.number }));
const showsName = computed(() => props.page.showName && props.page.name !== "");

const script = useScriptStore();
const groups = useGroupStore();
const shownElements = computed(() => design.elementsShownOn(props.page));
const problemsElement = computed(() => shownElements.value.find((element) => element.id === editor.openProblems && script.errorsOf(element.id).length > 0));

const shownGroups = computed(() => {
  const grouped = shownElements.value.filter((element) => element.group !== null);
  return new Map([...Map.groupBy(grouped, (element) => element.group ?? "")].map(([groupId, members]) => [groupId, groupRectOf(members)]));
});
const framedGroups = computed(() =>
  editor.mode === "design" ? design.selectedGroupIds.filter((groupId) => shownGroups.value.has(groupId) && sheetStore.membersOfGroup(groupId).length > 1) : [],
);
const framedMembers = computed(() => new Set(framedGroups.value.flatMap((groupId) => sheetStore.membersOfGroup(groupId).map((member) => member.id))));
const enclosingGroup = computed(() =>
  editor.mode === "design" && design.enclosingGroupId !== undefined && shownGroups.value.has(design.enclosingGroupId) ? design.enclosingGroupId : undefined,
);
const badgedGroups = computed(() => [...shownGroups.value.keys()].filter((groupId) => script.groupErrorsOf(groupId).length > 0));
const problemsGroup = computed(() => badgedGroups.value.find((groupId) => groupId === editor.openProblems));

function groupRectOf(members: readonly Element[]) {
  return boundingRect(members.map((member) => design.rectOf(member)));
}

function rectOfGroup(groupId: string) {
  return shownGroups.value.get(groupId) ?? boundingRect([]);
}

function groupLabel(groupId: string) {
  return sheetStore.findGroupById(groupId)?.key ?? t("groups.anonymous");
}

function elementCaption(element: Element): SelectionCaption {
  return {
    icon: newElementIcon(element.type === "shape" ? { type: element.type, display: element.display } : { type: element.type }),
    label: t(`elements.types.${element.type}`),
    ...(isNamedElement(element) && element.name !== "" ? { name: element.name } : {}),
    ...(element.group === null ? {} : { group: groupLabel(element.group) }),
  };
}

function groupCaption(groupId: string): SelectionCaption {
  const key = sheetStore.findGroupById(groupId)?.key;
  return { icon: IconGroup, label: t("groups.group"), ...(key === undefined ? {} : { name: key }) };
}

const elementsInReadingOrder = computed(() => shownElements.value.toSorted((a, b) => a.y - b.y || a.x - b.x));
const selectedElements = computed(() =>
  editor.mode === "design" ? shownElements.value.filter((element) => design.isSelected(element.id) && !framedMembers.value.has(element.id)) : [],
);
const linkedElements = computed(() => {
  if (editor.mode !== "design") {
    return [];
  }
  const selected = sheetStore.elements.filter((element) => design.isSelected(element.id));
  const selectedIds = new Set(selected.map((element) => element.id));
  const targetIds = new Set(selected.flatMap((element) => (element.type === "label" && element.for !== null ? [element.for] : [])));
  return shownElements.value.filter(
    (element) =>
      !selectedIds.has(element.id) && (targetIds.has(element.id) || (element.type === "label" && element.for !== null && selectedIds.has(element.for))),
  );
});
const resizable = computed(() => design.singleSelection !== undefined && design.gesture?.kind !== "move");
const editedLine = computed(() => {
  const single = design.singleSelection;
  return resizable.value && single?.type === "shape" && single.display === "line" && shownElements.value.includes(single) ? single : undefined;
});
const spotlight = computed(() => (design.gesture?.pageId === props.page.id ? design.gesture.pointer : undefined));
const lastSpotlight = shallowRef<Position>();
watch(spotlight, (position) => {
  if (position !== undefined) {
    lastSpotlight.value = position;
  }
});

const gridStyle = computed(() => ({
  "--columns": sheetStore.grid.columns,
  "--rows": sheetStore.grid.rows,
  ...(lastSpotlight.value === undefined ? {} : { "--spotlight-x": lastSpotlight.value.x, "--spotlight-y": lastSpotlight.value.y }),
}));
</script>

<template>
  <section class="sheet-page" :aria-labelledby="showsName ? nameId : undefined" :aria-label="showsName ? undefined : page.name || fallbackName">
    <h2 v-if="showsName" :id="nameId" class="sheet-page__name">{{ page.name }}</h2>
    <div class="sheet-page__frame">
      <div class="sheet-page__paper" :class="{ 'sheet-page__paper--design': editor.mode === 'design' }">
        <div
          class="sheet-page__grid"
          :class="{ 'sheet-page__grid--spotlight': spotlight !== undefined }"
          :style="gridStyle"
          :data-page-id="page.id"
          :role="editor.mode === 'design' ? 'listbox' : undefined"
          :aria-multiselectable="editor.mode === 'design' ? true : undefined"
          :aria-label="editor.mode === 'design' ? page.name || fallbackName : undefined"
        >
          <SheetElement v-for="element in elementsInReadingOrder" :key="element.id" :element="element" />
          <div
            v-for="element in linkedElements"
            :key="`linked-${element.id}`"
            class="sheet-page__linked"
            :style="{ gridArea: gridAreaOf(design.rectOf(element)) }"
            aria-hidden="true"
          />
          <SelectionFrame v-if="enclosingGroup !== undefined" :key="`enclosing-${enclosingGroup}`" :rect="rectOfGroup(enclosingGroup)" dashed />
          <SelectionFrame
            v-for="groupId in framedGroups"
            :key="`group-${groupId}`"
            :rect="rectOfGroup(groupId)"
            :caption="design.selectedGroupId === groupId ? groupCaption(groupId) : undefined"
          />
          <SelectionFrame
            v-for="element in selectedElements"
            :key="`selection-${element.id}`"
            :rect="design.rectOf(element)"
            :resize-for="resizable && editedLine?.id !== element.id ? element.id : undefined"
            :caption="design.singleSelection?.id === element.id ? elementCaption(element) : undefined"
          />
          <LinePointHandles v-if="editedLine" :key="`points-${editedLine.id}`" :element="editedLine" />
          <div
            v-for="groupId in badgedGroups"
            :key="`badge-${groupId}`"
            class="sheet-page__group-badge"
            :style="{ gridArea: gridAreaOf(rectOfGroup(groupId)) }"
          >
            <ErrorBadge :owner-id="groupId" :count="script.groupErrorsOf(groupId).length" />
          </div>
          <ProblemsPanel
            v-if="problemsElement"
            :key="problemsElement.id"
            :owner-id="problemsElement.id"
            :rect="design.rectOf(problemsElement)"
            :errors="script.errorsOf(problemsElement.id)"
          />
          <ProblemsPanel
            v-else-if="problemsGroup !== undefined"
            :key="problemsGroup"
            :owner-id="problemsGroup"
            :rect="rectOfGroup(problemsGroup)"
            :errors="script.groupErrorsOf(problemsGroup)"
          >
            <template #action>
              <IconButton :icon="IconLocate" :label="t('groups.edit', { name: groupLabel(problemsGroup) })" size="sm" @click="groups.editById(problemsGroup)" />
            </template>
          </ProblemsPanel>
        </div>
      </div>
    </div>
  </section>
</template>

<style lang="scss" scoped>
// The gap leaves room for the construction-tape frame of design mode between the name and the paper.
.sheet-page {
  @include flex(column, flex-start, flex-start, calc(4mm * var(--sheet-zoom, 1)));
}

// The name is not scaled with the page: it keeps its size on screen and is cut off at the page width.
.sheet-page__name {
  @include truncate;
  max-width: calc(var(--page-width) * var(--sheet-zoom, 1));
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

// The sheet zoom scales each page with a transform: text is laid out at its real size and only painted smaller or
// larger, so line breaks never change and the browser never resizes text on its own (with CSS `zoom`, Safari boosted
// text and kept 16 px text from shrinking below its minimum font size). A transform does not change the layout size,
// so the frame takes the scaled size of the page and the paper overflows it, scaled from the top-left corner.
.sheet-page__frame {
  flex-shrink: 0;
  width: calc(var(--page-width) * var(--sheet-zoom, 1));
  height: calc(var(--page-height) * var(--sheet-zoom, 1));
}

// The error badge of a group sits at the top-right corner of the box around its shown elements, above all elements.
// Only the badge takes the pointer.
.sheet-page__group-badge {
  position: relative;
  z-index: 2147483646;
  pointer-events: none;

  > * {
    pointer-events: auto;
  }
}

// A selected label lightly marks the element it belongs to, and a selected element its labels. The mark sits below the
// selection frames but above all elements.
.sheet-page__linked {
  $outline-width: screen-px(1.5px);

  z-index: 2147483645;
  outline: $outline-width dashed color-mix(in oklch, var(--color-primary) 70%, transparent);
  outline-offset: calc(-1 * #{$outline-width});
  background: color-mix(in oklch, var(--color-primary) 8%, transparent);
  pointer-events: none;
}

.sheet-page__paper {
  --page-radius: 1.5mm;

  position: relative;
  display: grid;
  place-content: center;
  width: var(--page-width);
  height: var(--page-height);
  border-radius: var(--page-radius);
  background: var(--sheet-paper);
  color: var(--sheet-ink);
  box-shadow: var(--shadow-lg);
  transform-origin: 0 0;
  scale: var(--sheet-zoom, 1);
}

// Each page is its own stacking context (the scale transform), so later pages paint above earlier ones. While a page
// shows an overlay (anything marked `data-overlay`: an open dropdown or completion list, the problems panel), it is
// raised above the other pages, so the overlay is never covered by the next page. The app header stays on top: the
// sheet viewport clips its content.
.sheet-page__paper:has([data-overlay]) {
  z-index: 1;
}

// `isolation` keeps elements with a negative z-index above the page background.
.sheet-page__grid {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: repeat(var(--columns), var(--cell-size));
  grid-template-rows: repeat(var(--rows), var(--cell-size));

  // While an element is moved or resized, the grid shows up in a circle around the pointer and fades out to its edge.
  &::after {
    --line-width: #{screen-px(1px)};
    --line-color: color-mix(in oklch, var(--sheet-primary) 45%, transparent);

    content: "";
    position: absolute;
    inset: 0 calc(-1 * var(--line-width)) calc(-1 * var(--line-width)) 0;
    z-index: 2147483647;
    background-image:
      linear-gradient(to right, var(--line-color) var(--line-width), transparent 0),
      linear-gradient(to bottom, var(--line-color) var(--line-width), transparent 0);
    background-size: var(--cell-size) var(--cell-size);
    mask-image: radial-gradient(
      circle screen-px(140px) at calc(var(--spotlight-x, 0) * var(--cell-size)) calc(var(--spotlight-y, 0) * var(--cell-size)),
      #000 25%,
      transparent
    );
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--duration-base) var(--easing-standard);
  }

  &--spotlight::after {
    opacity: 1;
    transition-duration: var(--duration-fast);
  }
}

// Design mode is marked by a construction-tape frame around every page. The mask cuts out the page area,
// so the tape is only painted outside the page and never covers its content or changes the layout.
.sheet-page__paper--design::before {
  --tape-width: 3mm;
  --tape-stripe: 2.5mm;

  content: "";
  position: absolute;
  inset: calc(-1 * var(--tape-width));
  padding: var(--tape-width);
  border-radius: calc(var(--page-radius) + var(--tape-width));
  background: repeating-linear-gradient(
    -45deg,
    var(--color-caution) 0 var(--tape-stripe),
    var(--color-caution-contrast) var(--tape-stripe) calc(2 * var(--tape-stripe))
  );
  mask:
    linear-gradient(#000 0 0) content-box exclude,
    linear-gradient(#000 0 0);
  pointer-events: none;
}
</style>
