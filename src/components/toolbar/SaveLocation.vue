<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { LOCATION_ICONS } from "@/components/ui/location-icons";
import { usePersistenceStore } from "@/stores/persistence-store";

const { t } = useI18n();
const persistence = usePersistenceStore();

const label = computed(() => (persistence.location === null ? "" : t(`saveLocation.${persistence.location.kind}`)));
</script>

<template>
  <span v-if="persistence.location" class="save-location" role="img" :aria-label="label" :title="label">
    <component :is="LOCATION_ICONS[persistence.location.kind]" class="save-location__icon" aria-hidden="true" />
  </span>
</template>

<style lang="scss" scoped>
// Where the sheet is saved, between the sheet name and the save status.
.save-location {
  @include flex(row, center, center);
  flex-shrink: 0;
  color: var(--color-text-muted);
}

.save-location__icon {
  @include icon-size(var(--icon-size-sm));
}
</style>
