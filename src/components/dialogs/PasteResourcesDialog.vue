<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { resourceTabInfo } from "@/components/dialogs/resources/resource-tabs";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useDialogOpen } from "@/composables/use-dialog-open";
import { isChoiceAvailable, RESOURCE_CHOICES, type ResourceChoice } from "@/model/resource-paste";
import { isResourceTab } from "@/model/resources";
import { useResourcePasteStore } from "@/stores/resource-paste-store";
import IconArrowRight from "~icons/lucide/arrow-right";
import IconLibraryBig from "~icons/lucide/library-big";

type AllChoice = ResourceChoice | "mixed";

const { t } = useI18n();
const resourcePaste = useResourcePasteStore();

const open = useDialogOpen("paste-resources");

function choiceOptions(available: (choice: ResourceChoice) => boolean): ChoiceOption<ResourceChoice>[] {
  return RESOURCE_CHOICES.map((choice) => ({
    value: choice,
    label: t(`pasteResourcesDialog.${choice}`),
    disabled: !available(choice),
    ...(choice === "skip" ? { tone: "danger" as const } : {}),
  }));
}

const allOptions = computed(() => choiceOptions((choice) => choice !== "existing" || resourcePaste.canAnyUseExisting));

const allChoice = computed<AllChoice>({
  get: () => resourcePaste.allChoice ?? "mixed",
  set: (choice) => {
    if (choice !== "mixed") {
      resourcePaste.chooseAll(choice);
    }
  },
});

const entries = computed(() =>
  resourcePaste.plan.entries.map((entry) => {
    const info = isResourceTab(entry.tab) ? resourceTabInfo[entry.tab] : undefined;
    return {
      entry,
      icon: info?.icon ?? IconLibraryBig,
      preview: info?.preview,
      options: choiceOptions((choice) => isChoiceAvailable(entry, choice)),
      choice: resourcePaste.choices[entry.id] ?? "copy",
    };
  }),
);
</script>

<template>
  <AppDialog v-model:open="open" :title="t('pasteResourcesDialog.title')" size="md">
    <div class="paste-resources">
      <p class="paste-resources__intro">{{ t("pasteResourcesDialog.intro") }}</p>
      <div class="paste-resources__all">
        <span class="paste-resources__all-label" aria-hidden="true">{{ t("pasteResourcesDialog.all") }}</span>
        <SegmentedControl v-model="allChoice" :label="t('pasteResourcesDialog.all')" :options="allOptions" />
      </div>
      <ul class="paste-resources__entries">
        <li v-for="{ entry, icon, preview, options, choice } in entries" :key="entry.id" class="paste-resources__entry">
          <span class="paste-resources__resource">
            <component :is="icon" class="paste-resources__icon" aria-hidden="true" />
            <code class="paste-resources__key">{{ entry.key }}</code>
            <template v-if="choice === 'copy' && entry.copyKey !== entry.key">
              <IconArrowRight class="paste-resources__arrow" :aria-label="t('pasteResourcesDialog.renamed', { key: entry.copyKey })" role="img" />
              <code class="paste-resources__key">{{ entry.copyKey }}</code>
            </template>
            <span v-if="preview" class="paste-resources__previews">
              <component :is="preview" :content="entry.content" :title="t('pasteResourcesDialog.pasted')" />
              <component :is="preview" v-if="entry.existing" :content="entry.existing.content" :title="t('pasteResourcesDialog.current')" />
            </span>
          </span>
          <SegmentedControl
            :model-value="choice"
            :label="t('pasteResourcesDialog.choice', { key: entry.key })"
            :options="options"
            @update:model-value="resourcePaste.choose(entry.id, $event)"
          />
        </li>
      </ul>
    </div>

    <template #footer>
      <AppButton variant="primary" @click="resourcePaste.confirm">{{ t("pasteResourcesDialog.paste") }}</AppButton>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
.paste-resources {
  @include flex(column, flex-start, stretch, var(--space-md));
  container-type: inline-size;
}

.paste-resources__intro {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.paste-resources__all,
.paste-resources__entry {
  @include flex(column, flex-start, flex-start, var(--space-xs));
}

.paste-resources__all {
  padding-bottom: var(--space-md);
  border-bottom: 1px solid var(--color-border);
}

.paste-resources__all-label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
}

.paste-resources__entries {
  @include flex(column, flex-start, stretch, var(--space-md));
}

.paste-resources__resource {
  @include flex(row, flex-start, center, var(--space-xs));
  min-width: 0;
  max-width: 100%;
}

.paste-resources__icon,
.paste-resources__arrow {
  @include icon-size(var(--icon-size-sm));
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.paste-resources__key {
  @include truncate;
  font-family: var(--font-family-mono);
  font-size: var(--font-size-sm);
}

.paste-resources__previews {
  @include flex(row, flex-start, center, var(--space-2xs));
  flex-shrink: 0;
}

// Wide enough: the resource on the left, its choice on the right, every choice aligned.
@container (width >= 30rem) {
  .paste-resources__all,
  .paste-resources__entry {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-md);
  }
}
</style>
