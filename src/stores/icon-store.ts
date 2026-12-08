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
  maskImageOfUrl,
  MAX_ICON_BYTES,
  svgBlob,
  type IconFileProblem,
  type SheetIcon,
} from "@/model/sheet-icons";
import { pickFileWithInput } from "@/persistence/disk-files";
import { referenceTarget } from "@/script";
import { useFileStore } from "@/stores/file-store";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

const MISSING_FILE_ICON = "warning";

const BUILT_IN_IMAGES: ReadonlyMap<string, string> = new Map(BUILT_IN_ICONS.map((icon) => [icon.key, iconMaskImage(icon.svg)]));

export const useIconStore = defineStore("icon", () => {
  const sheetStore = useSheetStore();
  const history = useHistoryStore();
  const script = useScriptStore();
  const toasts = useToastStore();
  const files = useFileStore();

  const isEditing = ref(false);
  const editedKey = ref<string | null>(null);
  const key = ref("");
  const file = ref("");
  const confirmingRemoval = ref(false);

  const customFiles = computed(() => new Map(sheetStore.icons.map((icon) => [icon.key, icon.file])));
  const isAdding = computed(() => editedKey.value === null);
  const editedUses = computed(() => (editedKey.value === null ? [] : usesOf(editedKey.value)));
  const problem = computed(() => (isEditing.value ? iconKeyProblem(sheetStore.icons, key.value, editedKey.value ?? undefined) : undefined));
  const image = computed(() => (file.value === "" ? undefined : fileImage(file.value)));

  function fileImage(id: string) {
    const state = files.stateOf(id);
    if (state.status === "missing") {
      return BUILT_IN_IMAGES.get(MISSING_FILE_ICON);
    }
    return state.status === "ready" ? maskImageOfUrl(state.url) : undefined;
  }

  function imageOf(iconKey: string) {
    const custom = customFiles.value.get(iconKey);
    return custom === undefined ? BUILT_IN_IMAGES.get(iconKey) : fileImage(custom);
  }

  function isMissing(iconKey: string) {
    const custom = customFiles.value.get(iconKey);
    return custom !== undefined && files.stateOf(custom).status === "missing";
  }

  function usesOf(iconKey: string) {
    return script.usesOf(referenceTarget("icon", iconKey));
  }

  async function readFile(picked: File): Promise<string | undefined> {
    const content = picked.size > MAX_ICON_BYTES ? undefined : iconSvg(await picked.text());
    const fileProblem: IconFileProblem | undefined = content === undefined ? "tooLarge" : iconFileProblem(content);
    if (content === undefined || fileProblem !== undefined) {
      toasts.showError(i18n.global.t(`iconsTab.fileProblems.${fileProblem ?? "tooLarge"}`, { file: picked.name }));
      return undefined;
    }
    return files.add(svgBlob(content));
  }

  async function add(picked: File, requestedKey?: string) {
    const id = await readFile(picked);
    if (id === undefined) {
      return;
    }
    isEditing.value = true;
    editedKey.value = null;
    key.value = requestedKey ?? iconKeyFromFileName(picked.name, iconKeys(sheetStore.icons));
    file.value = id;
  }

  async function pickNew(requestedKey?: string) {
    const picked = await pickFileWithInput("svg");
    if (picked !== undefined) {
      await add(picked, requestedKey);
    }
  }

  async function pickReplacement() {
    const picked = await pickFileWithInput("svg");
    if (picked !== undefined) {
      await replaceFile(picked);
    }
  }

  async function addFiles(dropped: readonly File[]) {
    const taken = iconKeys(sheetStore.icons);
    const added: SheetIcon[] = [];
    for (const picked of dropped) {
      const id = await readFile(picked);
      if (id !== undefined) {
        const iconKey = iconKeyFromFileName(picked.name, taken);
        taken.push(iconKey);
        added.push({ key: iconKey, file: id });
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
    file.value = icon.file;
  }

  async function replaceFile(picked: File) {
    const id = await readFile(picked);
    if (id !== undefined && isEditing.value) {
      file.value = id;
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
    const icon = { key: key.value, file: file.value };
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
    file,
    confirmingRemoval,
    isAdding,
    editedUses,
    problem,
    image,
    imageOf,
    isMissing,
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
