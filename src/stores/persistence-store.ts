import { defineStore } from "pinia";
import { ref, watch } from "vue";

import { i18n } from "@/i18n";

import type { DevSheet } from "@/model/dev-sheets";
import { sheetFileIds } from "@/model/resource-kinds";
import type { Sheet } from "@/model/sheet";
import { parseSheetFile, serializeSheet, type SheetFileError } from "@/model/sheet-file";
import { deleteBrowserSheet, listBrowserSheets, readBrowserSheet, touchBrowserSheet, writeBrowserSheet } from "@/persistence/browser-sheets";
import {
  downloadText,
  fileNameFor,
  hasFilePermission,
  pickFileToOpen,
  pickFileToSave,
  pickFileWithInput,
  readFileText,
  supportsFileSystemAccess,
  writeFileText,
} from "@/persistence/disk-files";
import { clearDraft, deleteFileHandle, readDraft, readFileHandle, writeDraft, writeFileHandle } from "@/persistence/local-state";
import { sameLocation, type SheetLocation } from "@/persistence/locations";
import { debounce } from "@/stores/debounce";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
import { useFileStore } from "@/stores/file-store";
import { useHistoryStore } from "@/stores/history-store";
import { useRecentStore, type RecentFile } from "@/stores/recent-store";
import { useSettingsStore } from "@/stores/settings-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

export const SAVE_DELAY = 2000;

export type SaveStatus = "draft" | "saved" | "unsaved" | "saving" | "error";
export type SaveTarget = "browser" | "disk";
export type LeaveChoice = "save" | "discard";
export type OpenError = SheetFileError | { code: "notFound" } | { code: "noPermission" } | { code: "readFailed" };

export interface OpenableSheet {
  location: SheetLocation;
  name: string;
  fileName?: string;
  usedAt: number;
}

type ReadResult = { ok: true; sheet: Sheet; fileName?: string } | { ok: false; error: OpenError };

type Question = { kind: "save-target" | "leave-sheet"; resolve: (answer: string | undefined) => void };

export const usePersistenceStore = defineStore("persistence", () => {
  const sheetStore = useSheetStore();
  const editor = useEditorStore();
  const dialogs = useDialogStore();
  const history = useHistoryStore();
  const recent = useRecentStore();
  const toasts = useToastStore();
  const settings = useSettingsStore();
  const files = useFileStore();

  const location = ref<SheetLocation | null>(null);
  const status = ref<SaveStatus>("draft");
  const ready = ref(false);
  const reopening = ref<RecentFile | null>(null);
  const openable = ref<OpenableSheet[]>([]);
  const canUseFiles = supportsFileSystemAccess();

  let active = false;
  let savedSnapshot = history.committed;
  let untouchedSnapshot: string | undefined = savedSnapshot;
  const pendingSave = debounce(() => (location.value === null ? storeDraft() : write(false)), SAVE_DELAY);
  let writing: Promise<boolean> = Promise.resolve(true);
  let question: Question | undefined;

  watch(() => history.committed, handleCommit);
  watch(
    () => settings.autosave,
    (enabled) => {
      if (enabled && status.value === "unsaved") {
        pendingSave.schedule();
      }
    },
  );
  watch(
    () => dialogs.current,
    (current) => {
      if (question !== undefined && current?.kind !== question.kind) {
        resolveQuestion(undefined);
      }
    },
  );

  async function start() {
    try {
      if (!(await restoreCurrent())) {
        await restoreDraft();
      }
    } catch {
      showBlank();
    }
    ready.value = true;
    active = true;
    void cleanUpFiles().catch(() => undefined);
  }

  async function showDevSheet({ sheet, files: embedded }: DevSheet) {
    await files.importFiles(embedded);
    sheetStore.load(sheet);
    ready.value = true;
  }

  async function cleanUpFiles() {
    const referenced = new Set(sheetFileIds(sheetStore.sheet));
    const browserSheets = await listBrowserSheets();
    const texts = [await readDraft(), ...(await Promise.all(browserSheets.map((sheet) => readBrowserSheet(sheet.id))))];
    for (const text of texts) {
      if (text === undefined) {
        continue;
      }
      const parsed = parseSheetFile(text);
      if (!parsed.ok) {
        return;
      }
      sheetFileIds(parsed.sheet).forEach((id) => referenced.add(id));
    }
    await files.cleanUp(referenced);
  }

  async function restoreCurrent() {
    const current = recent.current;
    if (current === null) {
      return false;
    }
    const file = current.kind === "disk" ? recent.findFile(current.id) : undefined;
    if (current.kind === "disk" && file === undefined) {
      return false;
    }
    const result = await readSheetAt(current, false);
    if (result.ok) {
      show(result.sheet, current);
      return true;
    }
    if (result.error.code === "noPermission" && file !== undefined) {
      reopening.value = file;
      return true;
    }
    return false;
  }

  async function restoreDraft() {
    const draft = await readDraft();
    const parsed = draft === undefined ? undefined : parseSheetFile(draft);
    if (parsed?.ok === true) {
      show(parsed.sheet, null);
    } else {
      showBlank();
    }
  }

  function handleCommit() {
    if (!active || reopening.value !== null) {
      return;
    }
    if (location.value === null) {
      pendingSave.schedule();
      return;
    }
    if (history.committed === savedSnapshot) {
      pendingSave.cancel();
      if (status.value === "unsaved") {
        status.value = "saved";
      }
      return;
    }
    if (status.value !== "saving") {
      status.value = "unsaved";
    }
    scheduleAutosave();
  }

  function scheduleAutosave() {
    if (settings.autosave) {
      pendingSave.schedule();
    }
  }

  async function storeDraft() {
    const snapshot = history.committed;
    try {
      await (snapshot === untouchedSnapshot ? clearDraft() : writeDraft(snapshot));
    } catch {
      return;
    }
  }

  function write(askPermission: boolean): Promise<boolean> {
    pendingSave.cancel();
    writing = writing.then(() => writeNow(askPermission));
    return writing;
  }

  async function writeNow(askPermission: boolean) {
    const target = location.value;
    if (target === null) {
      return false;
    }
    const snapshot = history.committed;
    if (snapshot === savedSnapshot && status.value === "saved") {
      return true;
    }
    const sheet = JSON.parse(snapshot) as Sheet;
    status.value = "saving";
    try {
      await writeTo(target, await sheetText(sheet, target.kind === "disk"), sheet.name, askPermission);
    } catch {
      if (sameLocation(target, location.value)) {
        status.value = "error";
      }
      return false;
    }
    if (sameLocation(target, location.value)) {
      savedSnapshot = snapshot;
      const changedMeanwhile = history.committed !== snapshot;
      status.value = changedMeanwhile ? "unsaved" : "saved";
      if (changedMeanwhile) {
        scheduleAutosave();
      }
    }
    return true;
  }

  async function writeTo(target: SheetLocation, text: string, name: string, askPermission: boolean) {
    const usedAt = Date.now();
    if (target.kind === "browser") {
      await writeBrowserSheet({ id: target.id, name, text, usedAt });
      return;
    }
    const handle = await readFileHandle(target.id);
    if (handle === undefined || !(await hasFilePermission(handle, askPermission))) {
      throw new Error("The file cannot be written");
    }
    await writeFileText(handle, text);
    recent.rememberFile({ id: target.id, name, fileName: handle.name, usedAt });
  }

  async function sheetText(sheet: Sheet, embedFiles: boolean) {
    return serializeSheet(sheet, embedFiles ? await files.exportFiles(sheetFileIds(sheet)) : {});
  }

  function show(sheet: Sheet, nextLocation: SheetLocation | null) {
    pendingSave.cancel();
    sheetStore.load(sheet);
    void files.touch(sheetFileIds(sheet));
    location.value = nextLocation;
    reopening.value = null;
    savedSnapshot = history.committed;
    untouchedSnapshot = undefined;
    status.value = nextLocation === null ? "draft" : "saved";
    recent.setCurrent(nextLocation);
    active = true;
  }

  function showBlank() {
    pendingSave.cancel();
    sheetStore.reset();
    location.value = null;
    reopening.value = null;
    savedSnapshot = history.committed;
    untouchedSnapshot = savedSnapshot;
    status.value = "draft";
    recent.setCurrent(null);
    active = true;
    void discardDraft();
  }

  async function showOpened(sheet: Sheet, target: SheetLocation, fileName: string | undefined) {
    dialogs.close();
    show(sheet, target);
    await markUsed(target, sheet.name, fileName);
    await discardDraft();
  }

  function discardDraft() {
    return clearDraft().catch(() => undefined);
  }

  async function readSheetAt(target: SheetLocation, askPermission: boolean): Promise<ReadResult> {
    if (target.kind === "browser") {
      const text = await readBrowserSheet(target.id);
      return text === undefined ? { ok: false, error: { code: "notFound" } } : readText(text);
    }
    const handle = await readFileHandle(target.id);
    if (handle === undefined) {
      return { ok: false, error: { code: "notFound" } };
    }
    if (!(await hasFilePermission(handle, askPermission))) {
      return { ok: false, error: { code: "noPermission" } };
    }
    return readHandle(handle);
  }

  async function readHandle(handle: FileSystemFileHandle): Promise<ReadResult> {
    const text = await readFileText(handle).catch(() => undefined);
    return text === undefined ? { ok: false, error: { code: "readFailed" } } : readText(text, handle.name);
  }

  async function markUsed(target: SheetLocation, name: string, fileName: string | undefined) {
    const usedAt = Date.now();
    if (target.kind === "browser") {
      await touchBrowserSheet(target.id, usedAt);
    } else {
      recent.rememberFile({ id: target.id, name, fileName: fileName ?? "", usedAt });
    }
  }

  function ask<Answer extends string>(kind: Question["kind"]): Promise<Answer | undefined> {
    resolveQuestion(undefined);
    return new Promise((resolve) => {
      question = { kind, resolve: (answer) => resolve(answer as Answer | undefined) };
      dialogs.open({ kind });
    });
  }

  function answer(value: string | undefined) {
    const pending = question;
    question = undefined;
    dialogs.close();
    pending?.resolve(value);
  }

  function resolveQuestion(value: string | undefined) {
    const pending = question;
    question = undefined;
    pending?.resolve(value);
  }

  function isTouched() {
    return history.committed !== untouchedSnapshot;
  }

  async function leaveCurrent() {
    editor.finishEditing();
    if (location.value !== null) {
      if ((!pendingSave.isPending() && status.value === "saved") || (settings.autosave && (await write(false)))) {
        return true;
      }
    } else if (reopening.value !== null || !isTouched()) {
      return true;
    }
    const choice = await ask<LeaveChoice>("leave-sheet");
    if (choice === "save") {
      return save();
    }
    return choice === "discard";
  }

  async function newSheet() {
    if (await leaveCurrent()) {
      dialogs.close();
      showBlank();
    }
  }

  async function save() {
    editor.finishEditing();
    return location.value === null ? saveAs() : write(true);
  }

  async function saveAs() {
    editor.finishEditing();
    const target = await ask<SaveTarget>("save-target");
    if (target === "browser") {
      return saveTo({ kind: "browser", id: crypto.randomUUID() });
    }
    if (target === "disk") {
      const handle = await pickFileToSave(fileNameFor(sheetStore.sheet.name, "sheet"));
      if (handle === undefined) {
        return false;
      }
      const id = await idForHandle(handle);
      await writeFileHandle(id, handle);
      return saveTo({ kind: "disk", id });
    }
    return false;
  }

  async function saveTo(target: SheetLocation) {
    pendingSave.cancel();
    location.value = target;
    recent.setCurrent(target);
    savedSnapshot = "";
    status.value = "unsaved";
    active = true;
    const saved = await write(true);
    if (saved) {
      await discardDraft();
    }
    return saved;
  }

  async function idForHandle(handle: FileSystemFileHandle) {
    for (const file of recent.files) {
      const known = await readFileHandle(file.id);
      if (known !== undefined && (await known.isSameEntry(handle))) {
        return file.id;
      }
    }
    return crypto.randomUUID();
  }

  async function showOpenDialog() {
    await refreshOpenable();
    dialogs.open({ kind: "open" });
  }

  async function refreshOpenable() {
    const browserSheets = (await listBrowserSheets().catch(() => [])).map((sheet): OpenableSheet => ({
      location: { kind: "browser", id: sheet.id },
      name: sheet.name,
      usedAt: sheet.usedAt,
    }));
    const files = recent.files.map((file): OpenableSheet => ({
      location: { kind: "disk", id: file.id },
      name: file.name,
      fileName: file.fileName,
      usedAt: file.usedAt,
    }));
    openable.value = [...browserSheets, ...files].toSorted((a, b) => b.usedAt - a.usedAt);
  }

  async function openSheet(target: SheetLocation) {
    if (sameLocation(target, location.value)) {
      dialogs.close();
      return;
    }
    if (!(await leaveCurrent())) {
      return;
    }
    const result = await readSheetAt(target, true);
    if (!result.ok) {
      failOpening(result.error);
      return;
    }
    await showOpened(result.sheet, target, result.fileName);
  }

  async function openFile() {
    if (!(await leaveCurrent())) {
      return;
    }
    if (supportsFileSystemAccess()) {
      await openFileWithHandle();
    } else {
      await openFileAsDraft();
    }
  }

  async function openFileWithHandle() {
    const handle = await pickFileToOpen();
    if (handle === undefined) {
      return;
    }
    const result = await readHandle(handle);
    if (!result.ok) {
      failOpening(result.error);
      return;
    }
    const id = await idForHandle(handle);
    await writeFileHandle(id, handle);
    await showOpened(result.sheet, { kind: "disk", id }, result.fileName);
  }

  async function openFileAsDraft() {
    const file = await pickFileWithInput("sheet");
    if (file === undefined) {
      return;
    }
    const result = await readText(await file.text());
    if (!result.ok) {
      failOpening(result.error);
      return;
    }
    dialogs.close();
    show(result.sheet, null);
    await storeDraft();
  }

  function failOpening(error: OpenError) {
    toasts.showError(openErrorMessage(error));
  }

  async function reopenFile() {
    const file = reopening.value;
    if (file === null) {
      return;
    }
    const target: SheetLocation = { kind: "disk", id: file.id };
    const result = await readSheetAt(target, true);
    if (!result.ok) {
      failOpening(result.error);
      return;
    }
    await showOpened(result.sheet, target, result.fileName);
  }

  async function removeOpenable(target: SheetLocation) {
    if (sameLocation(target, location.value)) {
      return;
    }
    if (target.kind === "browser") {
      await deleteBrowserSheet(target.id);
    } else {
      recent.forgetFile(target.id);
      await deleteFileHandle(target.id);
    }
    await refreshOpenable();
  }

  async function downloadCopy() {
    editor.finishEditing();
    downloadText(fileNameFor(sheetStore.sheet.name, "sheet"), await sheetText(sheetStore.sheet, true));
  }

  async function readText(text: string, fileName?: string): Promise<ReadResult> {
    const parsed = parseSheetFile(text);
    if (!parsed.ok) {
      return parsed;
    }
    await files.importFiles(parsed.files);
    return { ok: true, sheet: parsed.sheet, fileName };
  }

  function hasUnsavedChanges() {
    return history.hasUncommittedChanges() || pendingSave.isPending() || status.value === "unsaved" || status.value === "saving" || status.value === "error";
  }

  async function flush() {
    await pendingSave.flush();
  }

  return {
    location,
    status,
    ready,
    reopening,
    openable,
    canUseFiles,
    start,
    showDevSheet,
    newSheet,
    save,
    saveAs,
    showOpenDialog,
    openSheet,
    openFile,
    reopenFile,
    removeOpenable,
    downloadCopy,
    answer,
    hasUnsavedChanges,
    flush,
  };
});

function openErrorMessage(error: OpenError) {
  return i18n.global.t(`sheetFile.errors.${error.code}`, "version" in error ? { version: error.version } : {});
}
