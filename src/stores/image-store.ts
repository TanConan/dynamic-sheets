import { defineStore } from "pinia";
import { computed, ref, shallowReactive, shallowRef } from "vue";

import { i18n } from "@/i18n";
import { clampRect } from "@/model/layout";
import {
  elementSizeOfImage,
  imageKeyFromName,
  imageKeyFromUrl,
  imageKeyProblem,
  imageUrlProblem,
  type ImageInsertSource,
  type ImageSource,
  type SheetImage,
} from "@/model/sheet-images";
import { pickFileWithInput } from "@/persistence/disk-files";
import { prepareImageFile, type ImageFileProblem, type PreparedImage } from "@/persistence/image-files";
import { referenceTarget } from "@/script";
import { useDesignStore } from "@/stores/design-store";
import { useFileStore } from "@/stores/file-store";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

export type EditImageHost = "resources" | "element" | "sheet";

export type ImageInsertTarget =
  | { kind: "sheet"; pageId: string; position: { x: number; y: number } }
  | { kind: "textarea"; elementId: string; offset: number }
  | { kind: "element"; elementId: string };

export type ImageDisplay = { status: "loading" } | { status: "missing" } | { status: "broken"; url: string } | { status: "ready"; url: string };

type SourceKind = ImageSource["kind"];

interface StoredImage {
  id: string;
  name: string;
  width: number;
  height: number;
}

export interface NaturalSize {
  width: number;
  height: number;
}

interface Insertion {
  sources: ImageInsertSource[];
  target: ImageInsertTarget;
}

const LOADING: ImageDisplay = { status: "loading" };

export const useImageStore = defineStore("image", () => {
  const sheetStore = useSheetStore();
  const history = useHistoryStore();
  const script = useScriptStore();
  const toasts = useToastStore();
  const files = useFileStore();

  const host = ref<EditImageHost | null>(null);
  const editedKey = ref<string | null>(null);
  const key = ref("");
  const description = ref("");
  const sourceKind = ref<SourceKind>("file");
  const file = ref("");
  const url = ref("");
  const confirmingRemoval = ref(false);
  const insertion = shallowRef<Insertion | null>(null);
  const failedUrls = shallowReactive(new Set<string>());
  const naturalSizes = shallowReactive(new Map<string, NaturalSize>());

  const isEditing = computed(() => host.value !== null);
  const isAdding = computed(() => editedKey.value === null);
  const editedUses = computed(() => (editedKey.value === null ? [] : usesOf(editedKey.value)));
  const keyProblem = computed(() => (isEditing.value ? imageKeyProblem(sheetStore.images, key.value, editedKey.value ?? undefined) : undefined));
  const urlProblem = computed(() => (isEditing.value && sourceKind.value === "link" ? imageUrlProblem(url.value) : undefined));
  const canSave = computed(() => keyProblem.value === undefined && (sourceKind.value === "file" ? file.value !== "" : urlProblem.value === undefined));
  const source = computed(() => editedSource());

  function usesOf(imageKey: string) {
    return script.usesOf(referenceTarget("image", imageKey));
  }

  function displayOf(imageKey: string): ImageDisplay | undefined {
    const image = sheetStore.findImage(imageKey);
    return image === undefined ? undefined : displayOfSource(image.source);
  }

  function displayOfSource(source: ImageSource | undefined): ImageDisplay | undefined {
    if (source === undefined) {
      return undefined;
    }
    if (source.kind === "link") {
      return failedUrls.has(source.url) ? { status: "broken", url: source.url } : { status: "ready", url: source.url };
    }
    const state = files.stateOf(source.file);
    if (state.status === "ready") {
      return { status: "ready", url: state.url };
    }
    return state.status === "missing" ? { status: "missing" } : LOADING;
  }

  function urlOf(imageKey: string) {
    const display = displayOf(imageKey);
    return display?.status === "ready" || display?.status === "broken" ? display.url : undefined;
  }

  function descriptionOf(imageKey: string) {
    const text = sheetStore.findImage(imageKey)?.description.trim();
    return text === undefined || text === "" ? imageKey : text;
  }

  function reportLoad(loadedUrl: string, loaded: boolean) {
    if (loaded) {
      failedUrls.delete(loadedUrl);
    } else if (!loadedUrl.startsWith("blob:")) {
      failedUrls.add(loadedUrl);
    }
  }

  function detailsOf(source: ImageSource | undefined) {
    const { t } = i18n.global;
    const naturalSize = naturalSizeOf(source);
    const state = source?.kind === "file" ? files.stateOf(source.file) : undefined;
    return [
      ...(naturalSize === undefined ? [] : [t("imagesTab.pixels", { ...naturalSize })]),
      ...(state?.status === "ready" ? [t("imagesTab.kilobytes", { size: Math.max(1, Math.round(state.size / 1024)) })] : []),
    ].join(", ");
  }

  function sourceId(source: ImageSource) {
    return source.kind === "file" ? source.file : source.url;
  }

  function editedSource(): ImageSource | undefined {
    if (sourceKind.value === "file") {
      return file.value === "" ? undefined : { kind: "file", file: file.value };
    }
    return urlProblem.value === undefined ? { kind: "link", url: url.value.trim() } : undefined;
  }

  function takenKeys() {
    return sheetStore.images.map((image) => image.key);
  }

  function showFileProblem(problem: ImageFileProblem, name: string) {
    toasts.showError(i18n.global.t(`imagesTab.fileProblems.${problem}`, { file: name }));
  }

  async function prepareFile(picked: File): Promise<PreparedImage | undefined> {
    const prepared = await prepareImageFile(picked);
    if ("problem" in prepared) {
      showFileProblem(prepared.problem, picked.name);
      return undefined;
    }
    return prepared;
  }

  function open(nextHost: EditImageHost, imageKey: string | null) {
    const image = imageKey === null ? undefined : sheetStore.findImage(imageKey);
    host.value = nextHost;
    editedKey.value = image?.key ?? null;
    key.value = image?.key ?? "";
    description.value = image?.description ?? "";
    sourceKind.value = image?.source.kind ?? "file";
    file.value = image?.source.kind === "file" ? image.source.file : "";
    url.value = image?.source.kind === "link" ? image.source.url : "";
    confirmingRemoval.value = false;
  }

  function startAdding(requestedKey?: string) {
    open("resources", null);
    key.value = requestedKey ?? "";
  }

  function edit(imageKey: string) {
    open("resources", imageKey);
  }

  async function storeImageFile(picked: File): Promise<StoredImage | undefined> {
    const prepared = await prepareFile(picked);
    return prepared === undefined ? undefined : { id: await files.add(prepared.blob), name: picked.name, width: prepared.width, height: prepared.height };
  }

  function applyFile(stored: StoredImage) {
    file.value = stored.id;
    sourceKind.value = "file";
    recordSize({ kind: "file", file: stored.id }, stored);
    if (key.value === "" && isAdding.value) {
      key.value = imageKeyFromName(stored.name, takenKeys());
    }
  }

  async function useFile(picked: File) {
    const stored = await storeImageFile(picked);
    if (stored !== undefined && isEditing.value) {
      applyFile(stored);
    }
  }

  async function pickFile() {
    const picked = await pickFileWithInput("image");
    if (picked !== undefined) {
      await useFile(picked);
    }
  }

  function naturalSizeOf(source: ImageSource | undefined) {
    return source === undefined ? undefined : naturalSizes.get(sourceId(source));
  }

  function recordSize(source: ImageSource, { width, height }: NaturalSize) {
    naturalSizes.set(sourceId(source), { width, height });
  }

  function setUrl(next: string) {
    url.value = next;
    if (isAdding.value && key.value === "") {
      key.value = imageKeyFromUrl(next, takenKeys());
    }
  }

  async function addFiles(dropped: readonly File[]) {
    const taken = takenKeys();
    const added: SheetImage[] = [];
    for (const picked of dropped) {
      const stored = await storeImageFile(picked);
      if (stored !== undefined) {
        const imageKey = imageKeyFromName(picked.name, taken) || imageKeyFromName("image", taken);
        taken.push(imageKey);
        added.push({ key: imageKey, source: { kind: "file", file: stored.id }, description: "" });
      }
    }
    if (added.length > 0) {
      sheetStore.addImages(added);
      history.commit();
    }
    return added.map((image) => image.key);
  }

  function insertImages(sources: readonly ImageInsertSource[], target: ImageInsertTarget, nextHost: EditImageHost) {
    if (sources.length === 0) {
      return;
    }
    insertion.value = { sources: [...sources], target };
    void openNextInsertion(nextHost);
  }

  function addForElement(elementId: string) {
    insertion.value = { sources: [], target: { kind: "element", elementId } };
    open("element", null);
  }

  async function openNextInsertion(nextHost: EditImageHost) {
    const pending = insertion.value;
    const next = pending?.sources.shift();
    if (pending === null || next === undefined) {
      insertion.value = null;
      return;
    }
    if (next.kind === "link") {
      open(nextHost, null);
      sourceKind.value = "link";
      setUrl(next.url);
      return;
    }
    const stored = await storeImageFile(next.file);
    if (stored === undefined) {
      await openNextInsertion(nextHost);
      return;
    }
    open(nextHost, null);
    applyFile(stored);
  }

  function save() {
    const source = editedSource();
    const current = editedKey.value;
    if (!isEditing.value || !canSave.value || source === undefined) {
      return;
    }
    const image: SheetImage = { key: key.value, source, description: description.value.trim() };
    const currentHost = host.value ?? "resources";
    host.value = null;
    if (current !== null) {
      sheetStore.updateImage(current, image);
      history.commit(undefined, key.value === current ? undefined : { renames: [{ subject: "images", from: current, to: key.value }] });
      return;
    }
    sheetStore.addImages([image]);
    insertImage(image);
    history.commit();
    void openNextInsertion(currentHost);
  }

  function insertImage(image: SheetImage) {
    const target = insertion.value?.target;
    if (target === undefined) {
      return;
    }
    const reference = `#image.${image.key}`;
    if (target.kind === "element") {
      sheetStore.updateElement(target.elementId, { source: reference });
    } else if (target.kind === "textarea") {
      const text = `\${${reference}}`;
      const current = sheetStore.values[target.elementId];
      const source = typeof current === "string" ? current : "";
      const offset = Math.min(target.offset, source.length);
      sheetStore.setValue(target.elementId, source.slice(0, offset) + text + source.slice(offset));
      target.offset = offset + text.length;
    } else {
      placeElement(reference, target, naturalSizeOf(image.source));
    }
  }

  function placeElement(reference: string, target: Extract<ImageInsertTarget, { kind: "sheet" }>, naturalSize: NaturalSize | undefined) {
    const { columns, rows } = sheetStore.grid;
    const size =
      naturalSize === undefined
        ? undefined
        : elementSizeOfImage(naturalSize, sheetStore.sheet.layout.grid.cellSize, {
            w: columns - target.position.x,
            h: rows - target.position.y,
          });
    const element = sheetStore.addElement(target.pageId, "image", target.position);
    if (element === undefined) {
      return;
    }
    const rect = size === undefined ? element : clampRect({ ...element, ...size }, sheetStore.grid);
    sheetStore.updateElement(element.id, { source: reference, x: rect.x, y: rect.y, w: rect.w, h: rect.h });
    useDesignStore().select(element.id);
    target.position = { x: Math.min(columns - 1, rect.x + rect.w), y: target.position.y };
  }

  function cancel() {
    const currentHost = host.value ?? "resources";
    host.value = null;
    confirmingRemoval.value = false;
    if (insertion.value !== null) {
      void openNextInsertion(currentHost);
    }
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
    sheetStore.removeImage(current);
    history.commit();
    host.value = null;
  }

  function cancelRemove() {
    confirmingRemoval.value = false;
  }

  function move(imageKey: string, index: number) {
    sheetStore.moveImage(imageKey, index);
    history.commit(undefined, { moves: [{ subject: "images", key: imageKey }] });
  }

  return {
    host,
    isEditing,
    editedKey,
    key,
    description,
    sourceKind,
    file,
    url,
    confirmingRemoval,
    isAdding,
    editedUses,
    keyProblem,
    urlProblem,
    canSave,
    source,
    usesOf,
    displayOf,
    displayOfSource,
    urlOf,
    descriptionOf,
    detailsOf,
    reportLoad,
    startAdding,
    edit,
    pickFile,
    setUrl,
    addFiles,
    insertImages,
    naturalSizeOf,
    recordSize,
    addForElement,
    save,
    cancel,
    remove,
    confirmRemove,
    cancelRemove,
    move,
  };
});
