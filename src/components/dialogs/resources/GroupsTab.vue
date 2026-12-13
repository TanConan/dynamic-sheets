<script lang="ts" setup>
import { computed, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import EditGroupDialog from "@/components/dialogs/resources/EditGroupDialog.vue";
import GroupRow from "@/components/dialogs/resources/GroupRow.vue";
import AppButton from "@/components/ui/AppButton.vue";
import ReorderHandle from "@/components/ui/ReorderHandle.vue";
import { useExpandedKeys } from "@/composables/use-expanded-keys";
import { useHighlight } from "@/composables/use-highlight";
import { fuzzySearch } from "@/model/fuzzy-search";
import { useGroupStore } from "@/stores/group-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import IconPlus from "~icons/lucide/plus";

const props = defineProps<{
  query: string;
  highlight?: readonly string[];
}>();

const { t } = useI18n();
const sheetStore = useSheetStore();
const groups = useGroupStore();
const script = useScriptStore();
const root = useTemplateRef("root");
const { isExpanded, setExpanded } = useExpandedKeys();

const matches = computed(() =>
  fuzzySearch(
    sheetStore.groups,
    props.query,
    (group) => group.key,
    (group) => (group.visibleWhen.trim() === "" ? [] : [group.visibleWhen]),
  ),
);
const searching = computed(() => props.query.trim() !== "");

useHighlight(root, () => props.highlight);
</script>

<template>
  <div ref="root" class="groups-tab">
    <p v-if="searching && matches.length === 0" class="groups-tab__hint">{{ t("groupsTab.noMatches", { query: query.trim() }) }}</p>
    <p v-else-if="sheetStore.groups.length === 0" class="groups-tab__hint">{{ t("groupsTab.hint") }}</p>
    <ol v-if="matches.length > 0" class="groups-tab__list">
      <GroupRow
        v-for="({ item: group, highlights }, index) in matches"
        :key="group.key"
        :group="group"
        :highlights="highlights"
        :uses="groups.usesOf(group.key)"
        :errors="script.groupErrorsOf(group.id)"
        :expanded="isExpanded(group.key)"
        :data-highlight-key="group.key"
        data-reorder-item
        @update:expanded="setExpanded(group.key, $event)"
        @open="groups.edit(group.key)"
      >
        <template v-if="!searching" #actions>
          <ReorderHandle :index="index" :count="sheetStore.groups.length" :label="group.key" @move="groups.move(group.key, $event)" />
        </template>
      </GroupRow>
    </ol>
    <AppButton class="groups-tab__add" :icon="IconPlus" @click="groups.add()">{{ t("groupsTab.add") }}</AppButton>
    <EditGroupDialog host="resources" />
  </div>
</template>

<style lang="scss" scoped>
// The sheet's named groups in their own order with "Add group". While a search term is set (it matches keys and
// conditions), the best matches come first and the groups cannot be reordered.
.groups-tab {
  @include flex(column, flex-start, stretch, var(--space-lg));
}

.groups-tab__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.groups-tab__list {
  @include flex(column, flex-start, stretch);
}

.groups-tab__add {
  align-self: flex-start;
}
</style>
