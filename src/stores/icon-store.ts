import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { i18n } from "@/i18n";
import { BUILT_IN_ICONS } from "@/model/built-in-icons";
import {
  iconFileProblem,
  iconKeyFromFileName,
  iconKeyProblem,
  iconKeys,
  iconMaskImage,
  iconSvg,
  MAX_ICON_BYTES,
  type IconFileProblem,
  type SheetIcon,
} from "@/model/sheet-icons";
import { pickFileWithInput } from "@/persistence/disk-files";
import { referenceTarget } from "@/script";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

const BUILT_IN_IMAGES: ReadonlyMap<string, string> = new Map(BUILT_IN_ICONS.map((icon) => [icon.key, iconMaskImage(icon.svg)]));

export const useIconStore = defineStore("icon", () => {
  const sheetStore = useSheetStore();
  const history = useHistoryStore();
  const script = useScriptStore();
  const toasts = useToastStore();

  const isEditing = ref(false);
  const editedKey = ref<string | null>(null);
  const key = ref("");
  const svg = ref("");
  const confirmingRemoval = ref(false);

  const customImages = computed(() => new Map(sheetStore.icons.map((icon) => [icon.key, iconMaskImage(icon.svg)])));
  const isAdding = computed(() => editedKey.value === null);
  const editedUses = computed(() => (editedKey.value === null ? [] : usesOf(editedKey.value)));
  const problem = computed(() => (isEditing.value ? iconKeyProblem(sheetStore.icons, key.value, editedKey.value ?? undefined) : undefined));
  const image = computed(() => (svg.value === "" ? undefined : iconMaskImage(svg.value)));

  function imageOf(iconKey: string) {
    return customImages.value.get(iconKey) ?? BUILT_IN_IMAGES.get(iconKey);
  }

  function usesOf(iconKey: string) {
    return script.usesOf(referenceTarget("icon", iconKey));
  }

  async function readFile(file: File): Promise<string | undefined> {
    const content = file.size > MAX_ICON_BYTES ? undefined : iconSvg(await file.text());
    const fileProblem: IconFileProblem | undefined = content === undefined ? "tooLarge" : iconFileProblem(content);
    if (fileProblem !== undefined) {
      toasts.showError(i18n.global.t(`iconsTab.fileProblems.${fileProblem}`, { file: file.name }));
      return undefined;
    }
    return content;
  }

  async function add(file: File, requestedKey?: string) {
    const content = await readFile(file);
    if (content === undefined) {
      return;
    }
    isEditing.value = true;
    editedKey.value = null;
    key.value = requestedKey ?? iconKeyFromFileName(file.name, iconKeys(sheetStore.icons));
    svg.value = content;
  }

  async function pickNew(requestedKey?: string) {
    const file = await pickFileWithInput("svg");
    if (file !== undefined) {
      await add(file, requestedKey);
    }
  }

  async function pickReplacement() {
    const file = await pickFileWithInput("svg");
    if (file !== undefined) {
      await replaceFile(file);
    }
  }

  async function addFiles(files: readonly File[]) {
    const taken = iconKeys(sheetStore.icons);
    const added: SheetIcon[] = [];
    for (const file of files) {
      const content = await readFile(file);
      if (content !== undefined) {
        const iconKey = iconKeyFromFileName(file.name, taken);
        taken.push(iconKey);
        added.push({ key: iconKey, svg: content });
      }
    }
    if (added.length > 0) {
      sheetStore.addIcons(added);
      history.commit();
    }
    return added.map((icon) => icon.key);
  }

  function edit(iconKey: string) {
    const icon = sheetStore.findIcon(iconKey);
    if (icon === undefined) {
      return;
    }
    isEditing.value = true;
    editedKey.value = icon.key;
    key.value = icon.key;
    svg.value = icon.svg;
  }

  async function replaceFile(file: File) {
    const content = await readFile(file);
    if (content !== undefined && isEditing.value) {
      svg.value = content;
    }
  }

  function cancel() {
    isEditing.value = false;
    confirmingRemoval.value = false;
  }

  function save() {
    const current = editedKey.value;
    if (!isEditing.value || problem.value !== undefined) {
      return;
    }
    const icon = { key: key.value, svg: svg.value };
    if (current === null) {
      sheetStore.addIcons([icon]);
      history.commit();
    } else {
      sheetStore.updateIcon(current, icon);
      history.commit(undefined, key.value === current ? undefined : { renames: [{ subject: "icons", from: current, to: key.value }] });
    }
    isEditing.value = false;
  }

  function remove() {
    if (editedUses.value.length > 0) {
      confirmingRemoval.value = true;
    } else {
      confirmRemove();
    }
  }

  function confirmRemove() {
    const current = editedKey.value;
    confirmingRemoval.value = false;
    if (!isEditing.value || current === null) {
      return;
    }
    sheetStore.removeIcon(current);
    history.commit();
    isEditing.value = false;
  }

  function cancelRemove() {
    confirmingRemoval.value = false;
  }

  function move(iconKey: string, index: number) {
    sheetStore.moveIcon(iconKey, index);
    history.commit(undefined, { moves: [{ subject: "icons", key: iconKey }] });
  }

  return {
    isEditing,
    editedKey,
    key,
    svg,
    confirmingRemoval,
    isAdding,
    editedUses,
    problem,
    image,
    imageOf,
    usesOf,
    add,
    pickNew,
    pickReplacement,
    addFiles,
    edit,
    replaceFile,
    cancel,
    save,
    remove,
    confirmRemove,
    cancelRemove,
    move,
  };
});
