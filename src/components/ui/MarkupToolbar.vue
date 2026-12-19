<script lang="ts" setup>
import { computed, ref, shallowRef, useTemplateRef, watch, type Component } from "vue";
import { useI18n } from "vue-i18n";

import StylePreview from "@/components/dialogs/resources/StylePreview.vue";
import ColorSwatch from "@/components/ui/ColorSwatch.vue";
import IconButton from "@/components/ui/IconButton.vue";
import { commandKey } from "@/components/ui/shortcut-keys";
import type { MarkupToolbarField } from "@/composables/markup-toolbar-host";
import { useFocuslessTap } from "@/composables/use-focusless-tap";
import { useMarkupOptions, type MarkupStyleOption } from "@/composables/use-markup-toolbar";
import { listKey, listOfKey, LIST_LEVELS, type MarkupAction, type MarkupList, type MarkupState } from "@/script";
import IconArrowLeft from "~icons/lucide/arrow-left";
import IconBaseline from "~icons/lucide/baseline";
import IconBold from "~icons/lucide/bold";
import IconCodeXml from "~icons/lucide/code-xml";
import IconHeading from "~icons/lucide/heading";
import IconHighlighter from "~icons/lucide/highlighter";
import IconIndentDecrease from "~icons/lucide/indent-decrease";
import IconIndentIncrease from "~icons/lucide/indent-increase";
import IconItalic from "~icons/lucide/italic";
import IconList from "~icons/lucide/list";
import IconListOrdered from "~icons/lucide/list-ordered";
import IconPalette from "~icons/lucide/palette";
import IconPlus from "~icons/lucide/plus";
import IconRemoveFormatting from "~icons/lucide/remove-formatting";
import IconStrikethrough from "~icons/lucide/strikethrough";
import IconTable from "~icons/lucide/table";
import IconTag from "~icons/lucide/tag";
import IconUnderline from "~icons/lucide/underline";

type ColorPanel = "color" | "background" | "tag";
type Panel = ColorPanel | "blockStyle" | "styles" | "insert";

interface TextToggle {
  key: string;
  icon: Component;
  shortcut?: string;
}

const BLOCK_STYLES = ["h1", "h2", "h3", "quote", "callout"] as const;
const SEPARATOR_STYLE = "separator";
const SEPARATOR = `\${""; style: #style.${SEPARATOR_STYLE}}`;

const TEXT_TOGGLES: readonly TextToggle[] = [
  { key: "bold", icon: IconBold, shortcut: `${commandKey}B` },
  { key: "italic", icon: IconItalic, shortcut: `${commandKey}I` },
  { key: "underline", icon: IconUnderline, shortcut: `${commandKey}U` },
  { key: "strike", icon: IconStrikethrough },
];

const STYLES_WITH_BUTTONS: ReadonlySet<string> = new Set([
  ...TEXT_TOGGLES.map((toggle) => toggle.key),
  ...BLOCK_STYLES,
  ...(["bullet", "number"] as const).flatMap((list) => Array.from({ length: LIST_LEVELS }, (_, index) => listKey(list, index + 1))),
  SEPARATOR_STYLE,
]);

const props = defineProps<{
  field: MarkupToolbarField | undefined;
}>();

const { t } = useI18n();
const { rememberTouch, isTap } = useFocuslessTap();
const { colors, styles, tables } = useMarkupOptions();

const toolbar = useTemplateRef("toolbar");
const panel = ref<Panel>();
const shownField = shallowRef<MarkupToolbarField>();
const shownState = shallowRef<MarkupState>();

const state = computed(() => props.field?.state());
const sourceMode = computed(() => shownField.value?.sourceMode() === true);

const blocked = computed(() => shownState.value?.blocked !== undefined);
const spanDisabled = computed(() => blocked.value || shownState.value?.span !== true);
const lineLists = computed(() => [...(shownState.value?.lineReferences ?? [])].flatMap((key) => listOfKey(key) ?? []));
const currentBlockStyle = computed(() => BLOCK_STYLES.find((key) => shownState.value?.lineReferences.has(key)));
const isColorPanel = computed(() => panel.value === "color" || panel.value === "background" || panel.value === "tag");
const currentColor = computed(() => {
  const state = shownState.value;
  if (state === undefined || !isColorPanel.value) {
    return undefined;
  }
  if (panel.value === "tag") {
    return state.tag ? (state.background ?? "primary") : undefined;
  }
  return panel.value === "color" ? state.color : state.background;
});

function isList(list: MarkupList) {
  return lineLists.value.some((entry) => entry.list === list);
}

function canIndent(step: 1 | -1) {
  return lineLists.value.some((entry) => entry.level + step >= 1 && entry.level + step <= LIST_LEVELS);
}

function onTap(event: TouchEvent, action: () => void) {
  if (isTap(event)) {
    action();
  }
}

function run(action: MarkupAction) {
  if (!blocked.value || action.kind === "clear" || action.kind === "insert") {
    shownField.value?.apply(action);
  }
}

function toggleSource() {
  shownField.value?.toggleSource();
}

function openPanel(next: Panel) {
  if (blocked.value && next !== "insert") {
    return;
  }
  if (next === "tag" && shownState.value?.tagAllowed !== true) {
    return;
  }
  panel.value = next;
}

function tableInsert(key: string): MarkupAction {
  return { kind: "insert", text: `\${#table.${key}}`, block: true };
}

function choose(action: MarkupAction) {
  panel.value = undefined;
  run(action);
}

function chooseColor(key: string | undefined) {
  const current = panel.value;
  if (current === "tag") {
    choose({ kind: "tag", key });
  } else if (current === "color" || current === "background") {
    choose({ kind: "color", property: current, key });
  }
}

function styleAction(option: MarkupStyleOption): MarkupAction {
  return option.block ? { kind: "lineToggle", key: option.key } : { kind: "style", key: option.key };
}

function styleActive(option: MarkupStyleOption) {
  return (option.block ? shownState.value?.lineReferences : shownState.value?.references)?.has(option.key) === true;
}

const shownStyles = computed(() =>
  styles.value.filter((option) => !STYLES_WITH_BUTTONS.has(option.key) && (option.block ? shownState.value?.lines === true : shownState.value?.span === true)),
);

watch(
  state,
  (current) => {
    if (current === undefined) {
      return;
    }
    if (shownField.value !== props.field) {
      shownField.value = props.field;
      panel.value = undefined;
    }
    shownState.value = current;
  },
  { immediate: true },
);

watch(
  () => state.value !== undefined,
  (open) => {
    const element = toolbar.value;
    if (open) {
      panel.value = undefined;
    }
    if (element !== null && element.matches(":popover-open") !== open) {
      element.togglePopover(open);
    }
  },
  { flush: "post" },
);
</script>

<template>
  <div
    ref="toolbar"
    class="markup-toolbar"
    popover="manual"
    role="toolbar"
    :aria-label="t('markupToolbar.label')"
    @pointerdown.prevent
    @touchstart.passive="rememberTouch"
  >
    <span v-if="shownState && panel === undefined" class="markup-toolbar__groups">
      <span v-if="shownState.lines" class="markup-toolbar__group">
        <IconButton
          :icon="IconHeading"
          :label="t('markupToolbar.blockStyle')"
          size="sm"
          :pressed="currentBlockStyle !== undefined"
          :disabled="blocked"
          @touchend="onTap($event, () => openPanel('blockStyle'))"
          @click.prevent="openPanel('blockStyle')"
        />
        <IconButton
          :icon="IconList"
          :label="t('markupToolbar.bullet')"
          size="sm"
          :pressed="isList('bullet')"
          :disabled="blocked"
          @touchend="onTap($event, () => run({ kind: 'list', list: 'bullet' }))"
          @click.prevent="run({ kind: 'list', list: 'bullet' })"
        />
        <IconButton
          :icon="IconListOrdered"
          :label="t('markupToolbar.numbered')"
          size="sm"
          :pressed="isList('number')"
          :disabled="blocked"
          @touchend="onTap($event, () => run({ kind: 'list', list: 'number' }))"
          @click.prevent="run({ kind: 'list', list: 'number' })"
        />
        <IconButton
          :icon="IconIndentDecrease"
          :label="t('markupToolbar.outdent')"
          size="sm"
          :disabled="blocked || !canIndent(-1)"
          @touchend="onTap($event, () => run({ kind: 'indent', step: -1 }))"
          @click.prevent="run({ kind: 'indent', step: -1 })"
        />
        <IconButton
          :icon="IconIndentIncrease"
          :label="t('markupToolbar.indent')"
          size="sm"
          :disabled="blocked || !canIndent(1)"
          @touchend="onTap($event, () => run({ kind: 'indent', step: 1 }))"
          @click.prevent="run({ kind: 'indent', step: 1 })"
        />
      </span>
      <span class="markup-toolbar__group">
        <IconButton
          v-for="toggle in TEXT_TOGGLES"
          :key="toggle.key"
          :icon="toggle.icon"
          :label="t(`markupToolbar.${toggle.key}`)"
          :shortcut="toggle.shortcut"
          size="sm"
          :pressed="shownState.references.has(toggle.key)"
          :disabled="spanDisabled"
          @touchend="onTap($event, () => run({ kind: 'style', key: toggle.key }))"
          @click.prevent="run({ kind: 'style', key: toggle.key })"
        />
        <IconButton
          :icon="IconBaseline"
          :label="t('markupToolbar.color')"
          size="sm"
          :disabled="spanDisabled"
          @touchend="onTap($event, () => openPanel('color'))"
          @click.prevent="openPanel('color')"
        />
        <IconButton
          :icon="IconHighlighter"
          :label="t('markupToolbar.background')"
          size="sm"
          :disabled="spanDisabled"
          @touchend="onTap($event, () => openPanel('background'))"
          @click.prevent="openPanel('background')"
        />
        <IconButton
          :icon="IconTag"
          :label="t('markupToolbar.tag')"
          size="sm"
          :pressed="shownState.tag"
          :disabled="spanDisabled || !shownState.tagAllowed"
          @touchend="onTap($event, () => openPanel('tag'))"
          @click.prevent="openPanel('tag')"
        />
        <IconButton
          :icon="IconPalette"
          :label="t('markupToolbar.styles')"
          size="sm"
          :disabled="blocked || shownStyles.length === 0"
          @touchend="onTap($event, () => openPanel('styles'))"
          @click.prevent="openPanel('styles')"
        />
      </span>
      <span class="markup-toolbar__group">
        <IconButton
          v-if="shownState.lines"
          :icon="IconPlus"
          :label="t('markupToolbar.insert')"
          size="sm"
          @touchend="onTap($event, () => openPanel('insert'))"
          @click.prevent="openPanel('insert')"
        />
        <IconButton
          :icon="IconCodeXml"
          :label="t('markupToolbar.source')"
          :shortcut="`${commandKey}/`"
          size="sm"
          :pressed="sourceMode"
          @touchend="onTap($event, toggleSource)"
          @click.prevent="toggleSource()"
        />
        <IconButton
          :icon="IconRemoveFormatting"
          :label="t('markupToolbar.clear')"
          size="sm"
          @touchend="onTap($event, () => run({ kind: 'clear' }))"
          @click.prevent="run({ kind: 'clear' })"
        />
      </span>
    </span>
    <template v-else-if="panel">
      <span class="markup-toolbar__panel-header">
        <IconButton
          :icon="IconArrowLeft"
          :label="t('markupToolbar.back')"
          size="sm"
          @touchend="onTap($event, () => (panel = undefined))"
          @click.prevent="panel = undefined"
        />
        <span class="markup-toolbar__panel-title">{{ t(`markupToolbar.${panel}`) }}</span>
      </span>
      <span v-if="isColorPanel" class="markup-toolbar__colors">
        <button
          type="button"
          class="markup-toolbar__color markup-toolbar__color--none"
          :aria-pressed="currentColor === undefined"
          @touchend="onTap($event, () => chooseColor(undefined))"
          @click.prevent="chooseColor(undefined)"
        >
          {{ t("markupToolbar.none") }}
        </button>
        <button
          v-for="option in colors"
          :key="option.key"
          type="button"
          class="markup-toolbar__color"
          :title="option.key"
          :aria-label="option.key"
          :aria-pressed="currentColor === option.key"
          @touchend="onTap($event, () => chooseColor(option.key))"
          @click.prevent="chooseColor(option.key)"
        >
          <ColorSwatch :color="option.color" />
        </button>
      </span>
      <span v-else-if="panel === 'blockStyle'" class="markup-toolbar__items">
        <button
          type="button"
          class="markup-toolbar__item"
          :aria-pressed="currentBlockStyle === undefined"
          @touchend="onTap($event, () => choose({ kind: 'lineStyle', key: undefined }))"
          @click.prevent="choose({ kind: 'lineStyle', key: undefined })"
        >
          {{ t("markupToolbar.normal") }}
        </button>
        <button
          v-for="key in BLOCK_STYLES"
          :key="key"
          type="button"
          class="markup-toolbar__item"
          :aria-pressed="currentBlockStyle === key"
          @touchend="onTap($event, () => choose({ kind: 'lineStyle', key }))"
          @click.prevent="choose({ kind: 'lineStyle', key })"
        >
          {{ t(`markupToolbar.blockStyles.${key}`) }}
        </button>
      </span>
      <span v-else-if="panel === 'styles'" class="markup-toolbar__items markup-toolbar__items--scrolling">
        <button
          v-for="option in shownStyles"
          :key="option.key"
          type="button"
          class="markup-toolbar__item"
          :aria-pressed="styleActive(option)"
          @touchend="onTap($event, () => choose(styleAction(option)))"
          @click.prevent="choose(styleAction(option))"
        >
          <StylePreview :content="{ style: option.source }" :title="option.key" />
          <code>{{ option.key }}</code>
        </button>
      </span>
      <span v-else class="markup-toolbar__items markup-toolbar__items--scrolling">
        <button
          type="button"
          class="markup-toolbar__item"
          @touchend="onTap($event, () => choose({ kind: 'insert', text: SEPARATOR, block: true }))"
          @click.prevent="choose({ kind: 'insert', text: SEPARATOR, block: true })"
        >
          {{ t("markupToolbar.separator") }}
        </button>
        <button
          v-for="key in tables"
          :key="key"
          type="button"
          class="markup-toolbar__item"
          @touchend="onTap($event, () => choose(tableInsert(key)))"
          @click.prevent="choose(tableInsert(key))"
        >
          <IconTable aria-hidden="true" />
          <code>{{ key }}</code>
        </button>
      </span>
    </template>
  </div>
</template>

<style lang="scss" scoped>
// Peeks out of a header bar like an extension of it: centered below it, with the header's surface and border, covering
// the header's bottom border, rounded only at its bottom corners and casting its shadow only downwards. The header is
// the anchor named by `--header-anchor` – the dialog header for a field inside a dialog (set by AppDialog) – and the
// app header (`--app-header`) otherwise, where it sits right below the mode switch on wide screens; the app header is
// also the fallback when the named anchor cannot be used. It is never wider than its header. It is a manual popover, so
// it lies above the sheet and the dialog (it is a descendant of the dialog's field, so the dialog does not make it
// inert), and the zoom of the sheet does not scale it.
// It slides in from under its header and back: the translation and the top edge of `clip-path` move together, so only
// the part below the header's edge is ever visible (the clip also keeps the shadow off the header). While it slides
// out it still shows its last state, and only the base rule applies – so the row layout of the groups sits on an inner
// element, not on the popover. Its buttons never take the focus from the field: the selection they act on
// stays where it is. The groups (block group in block fields, text group, end group with Insert, Source and Clear) are
// separated by a wider gap than the buttons inside them; where they do not fit in one row (phones), they wrap.
.markup-toolbar {
  position: fixed;
  position-anchor: var(--header-anchor, --app-header);
  inset: auto;
  top: calc(anchor(bottom, anchor(--app-header bottom)) - 1px);
  left: anchor(center, anchor(--app-header center));
  translate: -50% -100%;
  width: max-content;
  max-width: min(36rem, calc(100vw - 1rem), anchor-size(width, 100vw));
  margin: 0;
  overflow: visible;
  padding: var(--space-2xs);
  border: 1px solid var(--color-border);
  border-top: none;
  border-radius: 0 0 var(--radius-md) var(--radius-md);
  background: var(--color-surface);
  box-shadow: var(--shadow-lg);
  clip-path: inset(100% -3rem 0);
  pointer-events: none;
  color: var(--color-text);
  font-family: var(--font-family-base);
  font-size: var(--font-size-sm);
  font-style: normal;
  font-weight: var(--font-weight-regular);
  line-height: var(--line-height-base);
  text-align: start;
  text-decoration: none;
  white-space: normal;
  transition:
    translate var(--duration-base) var(--easing-standard),
    clip-path var(--duration-base) var(--easing-standard),
    display var(--duration-base) allow-discrete,
    overlay var(--duration-base) allow-discrete;

  &:popover-open {
    translate: -50% 0;
    clip-path: inset(0 -3rem -3rem);
    pointer-events: auto;

    @starting-style {
      translate: -50% -100%;
      clip-path: inset(100% -3rem 0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}

.markup-toolbar__groups {
  @include flex(row, flex-start, center, var(--space-2xs) var(--space-sm));
  flex-wrap: wrap;
}

.markup-toolbar__group,
.markup-toolbar__panel-header {
  @include flex(row, flex-start, center, var(--space-2xs));
}

.markup-toolbar__panel-title {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}

.markup-toolbar__colors {
  display: grid;
  grid-template-columns: repeat(auto-fill, var(--control-height-sm));
  gap: var(--space-2xs);
  width: calc(7 * var(--control-height-sm) + 6 * var(--space-2xs));
  padding: var(--space-2xs);
}

.markup-toolbar__color {
  @include flex(row, center, center);
  height: var(--control-height-sm);
  border-radius: var(--radius-sm);

  &:hover {
    background: var(--color-surface-hover);
  }

  &[aria-pressed="true"] {
    box-shadow: inset 0 0 0 2px var(--color-primary);
  }

  &--none {
    grid-column: span 2;
    padding: 0 var(--space-xs);
    color: var(--color-text-muted);
    font-size: var(--font-size-xs);
  }
}

.markup-toolbar__items {
  @include flex(column, flex-start, stretch);
  min-width: 10rem;
  padding: var(--space-2xs) 0;

  &--scrolling {
    max-height: 16rem;
    overflow: auto;
  }
}

.markup-toolbar__item {
  @include flex(row, flex-start, center, var(--space-xs));
  min-height: var(--control-height-sm);
  padding: 0 var(--space-xs);
  border-radius: var(--radius-sm);
  text-align: start;

  &:hover {
    background: var(--color-surface-hover);
  }

  &[aria-pressed="true"] {
    background: var(--color-primary-subtle);
  }

  &:focus-visible {
    @include focus-ring(-2px);
  }
}
</style>
