<script lang="ts" setup>
import { computed, useId } from "vue";
import { useI18n } from "vue-i18n";

import ImagePreview from "@/components/dialogs/resources/ImagePreview.vue";
import UsesTree from "@/components/dialogs/resources/UsesTree.vue";
import AppButton from "@/components/ui/AppButton.vue";
import AppDialog from "@/components/ui/AppDialog.vue";
import ChoiceField from "@/components/ui/ChoiceField.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import TextField from "@/components/ui/TextField.vue";
import type { ChoiceOption } from "@/components/ui/types";
import { useKeyProblemMessage } from "@/composables/use-key-problem-message";
import { useOpenModel } from "@/composables/use-open-model";
import type { ImageSource } from "@/model/sheet-images";
import { useImageStore, type EditImageHost } from "@/stores/image-store";
import IconFileUp from "~icons/lucide/file-up";
import IconLink from "~icons/lucide/link";
import IconTrash from "~icons/lucide/trash";

const props = defineProps<{
  host: EditImageHost;
}>();

const { t } = useI18n();
const keyProblemMessage = useKeyProblemMessage();
const images = useImageStore();
const formId = useId();

const open = useOpenModel(
  () => images.host === props.host,
  () => images.cancel(),
);

const confirmingRemoval = useOpenModel(
  () => images.host === props.host && images.confirmingRemoval,
  () => images.cancelRemove(),
);

const sourceOptions = computed<ChoiceOption<ImageSource["kind"]>[]>(() => [
  { value: "file", label: t("editImageDialog.file"), icon: IconFileUp },
  { value: "link", label: t("editImageDialog.link"), icon: IconLink },
]);

const url = computed({
  get: () => images.url,
  set: (next: string) => images.setUrl(next),
});

const keyError = computed(() => keyProblemMessage(images.keyProblem, "image", images.key));
const urlError = computed(() => (images.urlProblem === undefined || images.url === "" ? undefined : t(`editImageDialog.urlProblems.${images.urlProblem}`)));

const status = computed(() => {
  const display = images.source === undefined ? undefined : images.displayOfSource(images.source);
  switch (display?.status) {
    case undefined:
      return t("editImageDialog.noPreview");
    case "missing":
      return t("editImageDialog.missing");
    case "broken":
      return t("editImageDialog.broken");
    default:
      return images.detailsOf(images.source) || undefined;
  }
});
</script>

<template>
  <AppDialog v-model:open="open" :title="images.isAdding ? t('editImageDialog.addTitle') : t('editImageDialog.title')" size="sm">
    <form :id="formId" class="edit-image" @submit.prevent="images.save">
      <div class="edit-image__preview">
        <ImagePreview class="edit-image__image" :content="{ source: images.source }" :title="images.description || images.key" />
        <p v-if="status" class="edit-image__status">{{ status }}</p>
      </div>
      <ChoiceField v-model="images.sourceKind" :label="t('editImageDialog.source')" :options="sourceOptions" />
      <div v-if="images.sourceKind === 'file'" class="edit-image__file">
        <AppButton :icon="IconFileUp" @click="images.pickFile()">
          {{ images.file === "" ? t("editImageDialog.chooseFile") : t("editImageDialog.replaceFile") }}
        </AppButton>
        <p class="edit-image__hint">{{ t("editImageDialog.fileHint") }}</p>
      </div>
      <TextField v-else v-model="url" :label="t('editImageDialog.url')" :hint="t('editImageDialog.urlHint')" :error="urlError" />
      <TextField v-model="images.key" autofocus :label="t('editImageDialog.key')" :error="keyError" code />
      <TextField v-model="images.description" :label="t('editImageDialog.description')" :hint="t('editImageDialog.descriptionHint')" />
    </form>
    <template #footer>
      <AppButton v-if="!images.isAdding" class="edit-image__remove" variant="danger" :icon="IconTrash" @click="images.remove">
        {{ t("editImageDialog.remove") }}
      </AppButton>
      <AppButton @click="images.cancel">{{ t("common.cancel") }}</AppButton>
      <AppButton variant="primary" type="submit" :form="formId" :disabled="!images.canSave">
        {{ images.isAdding ? t("editImageDialog.add") : t("editImageDialog.save") }}
      </AppButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmingRemoval"
      :title="t('editImageDialog.removeUsedTitle')"
      :message="t('editImageDialog.removeUsedMessage', { key: images.editedKey ?? '' }, images.editedUses.length)"
      :confirm-label="t('editImageDialog.removeAnyway')"
      :cancel-label="t('common.cancel')"
      @confirm="images.confirmRemove"
    >
      <UsesTree :uses="images.editedUses" />
    </ConfirmDialog>
  </AppDialog>
</template>

<style lang="scss" scoped>
.edit-image {
  @include flex(column, flex-start, stretch, var(--space-md));
}

// The whole image, large, with its pixel size and file size (or why it cannot be shown).
.edit-image__preview {
  @include flex(column, center, center, var(--space-xs));
}

.edit-image__image {
  width: 100%;
  height: 10rem;
  aspect-ratio: auto;
}

.edit-image__status,
.edit-image__hint {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.edit-image__file {
  @include flex(column, flex-start, flex-start, var(--space-xs));
}

// Remove sits at the start, away from Cancel and Save.
.edit-image__remove {
  margin-inline-end: auto;
}
</style>
