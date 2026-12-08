<script lang="ts" setup>
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import ColorSwatch from "@/components/ui/ColorSwatch.vue";
import { floatingPosition, type FloatingAnchor } from "@/components/ui/floating-position";
import IconButton from "@/components/ui/IconButton.vue";
import { commandKey } from "@/components/ui/shortcut-keys";
import type { MarkupColorOption } from "@/composables/use-markup-toolbar";
import { useFocuslessTap } from "@/composables/use-focusless-tap";
import type { MarkupAction, MarkupState } from "@/script";
import IconArrowLeft from "~icons/lucide/arrow-left";
import IconBaseline from "~icons/lucide/baseline";
import IconBold from "~icons/lucide/bold";
import IconHighlighter from "~icons/lucide/highlighter";
import IconItalic from "~icons/lucide/italic";
import IconRemoveFormatting from "~icons/lucide/remove-formatting";
import IconTag from "~icons/lucide/tag";

type ColorPanel = "color" | "background" | "tag";

const props = defineProps<{
  state: MarkupState | undefined;
  anchor: FloatingAnchor | undefined;
  colors: readonly MarkupColorOption[];
}>();

const emit = defineEmits<{
  apply: [action: MarkupAction];
}>();

const { t } = useI18n();
const { rememberTouch, isTap } = useFocuslessTap();

const toolbar = useTemplateRef("toolbar");
const panel = ref<ColorPanel>();
const open = ref(false);
const position = ref({ left: 0, top: 0 });

const blocked = computed(() => props.state?.blocked !== undefined);
const currentColor = computed(() => {
  const { state } = props;
  if (state === undefined || panel.value === undefined) {
    return undefined;
  }
  if (panel.value === "tag") {
    return state.tag ? (state.background ?? "primary") : undefined;
  }
  return state[panel.value];
});

function pressOnTap(event: TouchEvent, action: () => void) {
  if (isTap(event)) {
    action();
  }
}

function run(action: MarkupAction) {
  if (!blocked.value || action.kind === "clear") {
    emit("apply", action);
  }
}

function openPanel(next: ColorPanel) {
  if (!blocked.value && (next !== "tag" || props.state?.tagAllowed === true)) {
    panel.value = next;
  }
}

function choose(key: string | undefined) {
  const current = panel.value;
  panel.value = undefined;
  if (current === "tag") {
    run({ kind: "tag", key });
  } else if (current !== undefined) {
    run({ kind: "color", property: current, key });
  }
}

async function place() {
  open.value = props.state !== undefined && props.anchor !== undefined;
  const { anchor } = props;
  if (!open.value || anchor === undefined) {
    panel.value = undefined;
    return;
  }
  position.value = { left: 0, top: 0 };
  await nextTick();
  const element = toolbar.value;
  const placed = element === null ? undefined : floatingPosition(element, anchor, "above");
  if (placed === undefined) {
    open.value = false;
    return;
  }
  position.value = { left: placed.left, top: placed.top };
}

watch(() => [props.state, props.anchor, panel.value] as const, place, { flush: "post" });
</script>

<template>
  <div
    v-show="open"
    ref="toolbar"
    class="markup-toolbar"
    role="toolbar"
    :aria-label="t('markupToolbar.label')"
    :data-overlay="open ? '' : undefined"
    :style="{ left: `${position.left}px`, top: `${position.top}px` }"
    @pointerdown.prevent
    @touchstart.passive="rememberTouch"
  >
    <template v-if="state && panel === undefined">
      <span class="markup-toolbar__buttons">
        <IconButton
          :icon="IconBold"
          :label="t('markupToolbar.bold')"
          :shortcut="`${commandKey}B`"
          size="sm"
          :pressed="state.bold"
          :disabled="blocked"
          @touchend="pressOnTap($event, () => run({ kind: 'toggle', property: 'fontWeight' }))"
          @click.prevent="run({ kind: 'toggle', property: 'fontWeight' })"
        />
        <IconButton
          :icon="IconItalic"
          :label="t('markupToolbar.italic')"
          :shortcut="`${commandKey}I`"
          size="sm"
          :pressed="state.italic"
          :disabled="blocked"
          @touchend="pressOnTap($event, () => run({ kind: 'toggle', property: 'fontStyle' }))"
          @click.prevent="run({ kind: 'toggle', property: 'fontStyle' })"
        />
        <IconButton
          :icon="IconBaseline"
          :label="t('markupToolbar.color')"
          size="sm"
          :disabled="blocked"
          @touchend="pressOnTap($event, () => openPanel('color'))"
          @click.prevent="openPanel('color')"
        />
        <IconButton
          :icon="IconHighlighter"
          :label="t('markupToolbar.background')"
          size="sm"
          :disabled="blocked"
          @touchend="pressOnTap($event, () => openPanel('background'))"
          @click.prevent="openPanel('background')"
        />
        <IconButton
          :icon="IconTag"
          :label="t('markupToolbar.tag')"
          size="sm"
          :pressed="state.tag"
          :disabled="blocked || !state.tagAllowed"
          @touchend="pressOnTap($event, () => openPanel('tag'))"
          @click.prevent="openPanel('tag')"
        />
        <IconButton
          :icon="IconRemoveFormatting"
          :label="t('markupToolbar.clear')"
          size="sm"
          @touchend="pressOnTap($event, () => run({ kind: 'clear' }))"
          @click.prevent="run({ kind: 'clear' })"
        />
      </span>
      <p v-if="state.blocked" class="markup-toolbar__hint">{{ t(`markupToolbar.blocked.${state.blocked}`) }}</p>
      <p v-else-if="!state.tagAllowed" class="markup-toolbar__hint">{{ t("markupToolbar.noTagForControls") }}</p>
    </template>
    <template v-else-if="panel">
      <span class="markup-toolbar__panel-header">
        <IconButton
          :icon="IconArrowLeft"
          :label="t('markupToolbar.back')"
          size="sm"
          @touchend="pressOnTap($event, () => (panel = undefined))"
          @click.prevent="panel = undefined"
        />
        <span class="markup-toolbar__panel-title">{{ t(`markupToolbar.${panel}`) }}</span>
      </span>
      <span class="markup-toolbar__colors">
        <button
          type="button"
          class="markup-toolbar__color markup-toolbar__color--none"
          :aria-pressed="currentColor === undefined"
          @touchend="pressOnTap($event, () => choose(undefined))"
          @click.prevent="choose(undefined)"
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
          @touchend="pressOnTap($event, () => choose(option.key))"
          @click.prevent="choose(option.key)"
        >
          <ColorSwatch :color="option.color" />
        </button>
      </span>
    </template>
  </div>
</template>

<style lang="scss" scoped>
// Floats above the selection in a template field, positioned inside its field like FloatingListbox (see there). Its
// buttons never take the focus from the field: the selection they act on stays where it is. Inside the sheet it is
// scaled back to keep its size on screen.
.markup-toolbar {
  position: absolute;
  z-index: 10;
  max-width: min(18rem, calc(100vw - 1rem));
  padding: var(--space-2xs);
  @include floating-surface;
  color: var(--color-text);
  font-family: var(--font-family-base);
  font-size: var(--font-size-sm);
  font-style: normal;
  font-weight: var(--font-weight-regular);
  line-height: var(--line-height-base);
  text-align: start;
  white-space: normal;
  @include keep-screen-size(0 0);
}

.markup-toolbar__buttons,
.markup-toolbar__panel-header {
  @include flex(row, flex-start, center, var(--space-2xs));
}

.markup-toolbar__hint {
  max-width: 16rem;
  margin: var(--space-2xs) var(--space-xs) var(--space-xs);
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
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
</style>
