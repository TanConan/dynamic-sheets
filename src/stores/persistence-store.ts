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
  fileVersion,
  hasFilePermission,
  isMissingFileError,
  pickFileToOpen,
  pickFileToSave,
  pickFileWithInput,
  readFileText,
  supportsFileSystemAccess,
  writeFileText,
} from "@/persistence/disk-files";
import { createDriveFile, DriveError, driveFileInfo, readDriveFile, updateDriveFile } from "@/persistence/google-drive";
import { pickDriveFolder, pickDriveSheet, type PickerOptions } from "@/persistence/google-picker";
import { clearDraft, deleteFileHandle, readDraft, readFileHandle, writeDraft, writeFileHandle } from "@/persistence/local-state";
import { sameLocation, type FileLocationKind, type SheetLocation } from "@/persistence/locations";
import { debounce } from "@/stores/debounce";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
import { useFileStore } from "@/stores/file-store";
import { useGoogleAuthStore } from "@/stores/google-auth-store";
import { useHistoryStore } from "@/stores/history-store";
import { useRecentStore, type RecentFile } from "@/stores/recent-store";
import { useSettingsStore } from "@/stores/settings-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";
import IconArchiveRestore from "~icons/lucide/archive-restore";
import IconCloudDownload from "~icons/lucide/cloud-download";
import IconHardDriveDownload from "~icons/lucide/hard-drive-download";

export const SAVE_DELAY = 2000;

export type SaveStatus = "draft" | "saved" | "unsaved" | "saving" | "error";
export type SaveTarget = "browser" | "disk" | "drive";
export type LeaveChoice = "save" | "discard";
export type ConflictChoice = "overwrite" | "load" | "copy";
export type OpenError = SheetFileError | { code: "notFound" } | { code: "noPermission" } | { code: "readFailed" };

export interface OpenableSheet {
  location: SheetLocation;
  name: string;
  fileName?: string;
  usedAt: number;
}

type ReadResult = { ok: true; sheet: Sheet; fileName?: string; version?: string } | { ok: false; error: OpenError };

type Question = { kind: "save-target" | "leave-sheet" | "file-conflict"; resolve: (answer: string | undefined) => void };

const LOADED_LATEST_ICONS = { disk: IconHardDriveDownload, drive: IconCloudDownload };

class FileConflict extends Error {
  constructor() {
    super("The file was changed elsewhere");
  }
}

export const usePersistenceStore = defineStore("persistence", () => {
  const sheetStore = useSheetStore();
  const editor = useEditorStore();
  const dialogs = useDialogStore();
  const history = useHistoryStore();
  const recent = useRecentStore();
  const toasts = useToastStore();
  const settings = useSettingsStore();
  const files = useFileStore();
  const googleAuth = useGoogleAuthStore();

  const location = ref<SheetLocation | null>(null);
  const status = ref<SaveStatus>("draft");
  const ready = ref(false);
  const reopening = ref<RecentFile | null>(null);
  const openable = ref<OpenableSheet[]>([]);
  const canUseFiles = supportsFileSystemAccess();
  const canUseDrive = googleAuth.configured;

  let active = false;
  let savedSnapshot = history.committed;
  let untouchedSnapshot: string | undefined = savedSnapshot;
  const pendingSave = debounce(savePending, SAVE_DELAY);
  let writing: Promise<boolean> = Promise.resolve(true);
  let question: Question | undefined;
  let savedVersion: string | undefined;
  let conflict = false;
  let fileMissing = false;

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
    const texts = [(await readDraft())?.text, ...(await Promise.all(browserSheets.map((sheet) => readBrowserSheet(sheet.id))))];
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
    const file = current.kind === "browser" ? undefined : recent.findFile(current.kind, current.id);
    if (current.kind !== "browser" && file === undefined) {
      return false;
    }
    if (current.kind === "drive" && !canUseDrive) {
      return false;
    }
    const result = await readSheetAt(current, false);
    if (result.ok) {
      show(result.sheet, current, result.version);
      await takeOverDraft(current);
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
    const parsed = draft === undefined ? undefined : parseSheetFile(draft.text);
    if (draft === undefined || parsed?.ok !== true) {
      showBlank();
      return;
    }
    show(parsed.sheet, null);
    if (draft.location !== null) {
      await storeDraft();
      announceRestored();
    }
  }

  async function takeOverDraft(target: SheetLocation) {
    const draft = await readDraft().catch(() => undefined);
    const parsed = draft !== undefined && sameLocation(draft.location, target) ? parseSheetFile(draft.text) : undefined;
    if (draft === undefined || parsed?.ok !== true || !sameLocation(target, location.value)) {
      await discardDraft();
      return;
    }
    sheetStore.replace(parsed.sheet);
    history.commit();
    if (history.committed === savedSnapshot) {
      await discardDraft();
      return;
    }
    savedVersion = draft.version;
    announceRestored();
  }

  function announceRestored() {
    const name = sheetStore.sheet.name || i18n.global.t("toolbar.untitled");
    toasts.show({ message: i18n.global.t("savedFile.restored", { name }), icon: IconArchiveRestore });
  }

  function handleCommit() {
    if (!active || reopening.value !== null) {
      return;
    }
    if (location.value !== null && history.committed === savedSnapshot) {
      pendingSave.cancel();
      if (status.value !== "saved") {
        void discardDraft();
      }
      if (status.value === "unsaved") {
        status.value = "saved";
      }
      return;
    }
    if (location.value !== null && status.value !== "saving") {
      status.value = conflict || fileMissing ? "error" : "unsaved";
    }
    pendingSave.schedule();
  }

  async function savePending() {
    await storeDraft();
    if (location.value !== null && settings.autosave && !conflict && !fileMissing) {
      await autosave();
    }
  }

  async function storeDraft() {
    const snapshot = history.committed;
    const target = location.value;
    const clean = snapshot === (target === null ? untouchedSnapshot : savedSnapshot);
    try {
      await (clean ? clearDraft() : writeDraft({ text: snapshot, location: target === null ? null : { ...target }, version: savedVersion }));
    } catch {
      return;
    }
  }

  async function autosave() {
    if (!(await write(false)) && conflict) {
      await resolveConflict();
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
    const expectedVersion = savedVersion;
    status.value = "saving";
    let version: string | undefined;
    try {
      if (target.kind === "drive") {
        await driveToken(askPermission);
      }
      version = await writeTo(target, await sheetText(sheet, target.kind !== "browser"), sheet.name, askPermission, expectedVersion);
    } catch (error) {
      if (sameLocation(target, location.value)) {
        noteWriteFailure(error);
        status.value = "error";
        await storeDraft();
      }
      return false;
    }
    if (sameLocation(target, location.value)) {
      savedSnapshot = snapshot;
      savedVersion = version;
      const changedMeanwhile = history.committed !== snapshot;
      status.value = changedMeanwhile ? "unsaved" : "saved";
      if (changedMeanwhile) {
        pendingSave.schedule();
      } else {
        await discardDraft();
      }
    }
    return true;
  }

  function noteWriteFailure(error: unknown) {
    if (error instanceof FileConflict) {
      conflict = true;
    } else if (isMissingFileError(error) || (error instanceof DriveError && error.kind === "notFound")) {
      fileMissing = true;
    } else if (error instanceof DriveError && error.kind === "unauthorized") {
      googleAuth.forgetToken();
    }
  }

  async function writeTo(target: SheetLocation, text: string, name: string, askPermission: boolean, expectedVersion: string | undefined) {
    const usedAt = Date.now();
    if (target.kind === "browser") {
      await writeBrowserSheet({ id: target.id, name, text, usedAt });
      return undefined;
    }
    if (target.kind === "drive") {
      return writeDriveFile(target.id, text, name, usedAt, expectedVersion);
    }
    const handle = await readFileHandle(target.id);
    if (handle === undefined || !(await hasFilePermission(handle, askPermission))) {
      throw new Error("The file cannot be written");
    }
    expectVersion(await fileVersion(handle), expectedVersion);
    const version = await writeFileText(handle, text);
    recent.rememberFile({ kind: "disk", id: target.id, name, fileName: handle.name, usedAt });
    return version;
  }

  function expectVersion(current: string | undefined, expected: string | undefined) {
    if (expected !== undefined && current !== expected) {
      throw new FileConflict();
    }
  }

  async function driveToken(signIn: boolean) {
    const token = await googleAuth.accessToken(signIn);
    if (token === undefined) {
      throw new DriveError("unauthorized");
    }
    return token;
  }

  async function writeDriveFile(id: string, text: string, name: string, usedAt: number, expectedVersion: string | undefined) {
    const token = await driveToken(false);
    const info = await driveFileInfo(token, id);
    expectVersion(info.revision, expectedVersion);
    const revision = await updateDriveFile(token, id, text);
    recent.rememberFile({ kind: "drive", id, name, fileName: info.name, usedAt });
    return revision;
  }

  async function sheetText(sheet: Sheet, embedFiles: boolean) {
    return serializeSheet(sheet, embedFiles ? await files.exportFiles(sheetFileIds(sheet)) : {});
  }

  function show(sheet: Sheet, nextLocation: SheetLocation | null, version?: string) {
    pendingSave.cancel();
    sheetStore.load(sheet);
    void files.touch(sheetFileIds(sheet));
    location.value = nextLocation;
    reopening.value = null;
    savedSnapshot = history.committed;
    untouchedSnapshot = undefined;
    status.value = nextLocation === null ? "draft" : "saved";
    resetFileState(version);
    recent.setCurrent(nextLocation);
    active = true;
  }

  function resetFileState(version: string | undefined) {
    savedVersion = version;
    conflict = false;
    fileMissing = false;
  }

  function showBlank() {
    pendingSave.cancel();
    sheetStore.reset();
    location.value = null;
    reopening.value = null;
    savedSnapshot = history.committed;
    untouchedSnapshot = savedSnapshot;
    status.value = "draft";
    resetFileState(undefined);
    recent.setCurrent(null);
    active = true;
    void discardDraft();
  }

  async function showOpened(result: Extract<ReadResult, { ok: true }>, target: SheetLocation) {
    dialogs.close();
    show(result.sheet, target, result.version);
    await takeOverDraft(target);
    await markUsed(target, result.sheet.name, result.fileName);
  }

  function discardDraft() {
    return clearDraft().catch(() => undefined);
  }

  async function readSheetAt(target: SheetLocation, askPermission: boolean): Promise<ReadResult> {
    if (target.kind === "browser") {
      const text = await readBrowserSheet(target.id);
      return text === undefined ? { ok: false, error: { code: "notFound" } } : readText(text);
    }
    if (target.kind === "drive") {
      return readDriveSheet(target.id, askPermission);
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

  async function readDriveSheet(id: string, signIn: boolean): Promise<ReadResult> {
    const token = await googleAuth.accessToken(signIn);
    if (token === undefined) {
      return { ok: false, error: { code: "noPermission" } };
    }
    try {
      const file = await readDriveFile(token, id);
      const result = await readText(file.text, file.name);
      return result.ok ? { ...result, version: file.revision } : result;
    } catch (error) {
      return { ok: false, error: { code: driveReadError(error) } };
    }
  }

  function driveReadError(error: unknown): "notFound" | "noPermission" | "readFailed" {
    if (!(error instanceof DriveError)) {
      return "readFailed";
    }
    if (error.kind === "unauthorized") {
      googleAuth.forgetToken();
      return "noPermission";
    }
    return error.kind === "notFound" ? "notFound" : "readFailed";
  }

  async function readHandle(handle: FileSystemFileHandle): Promise<ReadResult> {
    const file = await readFileText(handle).catch(() => undefined);
    if (file === undefined) {
      return { ok: false, error: { code: "readFailed" } };
    }
    const result = await readText(file.text, handle.name);
    return result.ok ? { ...result, version: file.version } : result;
  }

  async function markUsed(target: SheetLocation, name: string, fileName: string | undefined) {
    const usedAt = Date.now();
    if (target.kind === "browser") {
      await touchBrowserSheet(target.id, usedAt);
    } else {
      recent.rememberFile({ kind: target.kind, id: target.id, name, fileName: fileName ?? "", usedAt });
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
      if ((!pendingSave.isPending() && status.value === "saved") || (settings.autosave && !conflict && (await write(false)))) {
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
    if (location.value === null || fileMissing) {
      return saveAs();
    }
    conflict = false;
    if (await write(true)) {
      return true;
    }
    if (conflict) {
      return resolveConflict();
    }
    if (fileMissing) {
      return saveAs();
    }
    return false;
  }

  async function saveAs() {
    editor.finishEditing();
    const target = await ask<SaveTarget>("save-target");
    if (target === "browser") {
      return saveTo({ kind: "browser", id: crypto.randomUUID() });
    }
    if (target === "disk" || target === "drive") {
      return saveToNewFile(target);
    }
    return false;
  }

  function saveToNewFile(kind: FileLocationKind) {
    return kind === "drive" ? saveToNewDriveFile() : saveToNewDiskFile();
  }

  async function saveToNewDiskFile() {
    const handle = await pickFileToSave(fileNameFor(sheetStore.sheet.name, "sheet"));
    if (handle === undefined) {
      return false;
    }
    const id = await idForHandle(handle);
    await writeFileHandle(id, handle);
    return saveTo({ kind: "disk", id });
  }

  async function saveToNewDriveFile() {
    const token = await googleAuth.accessToken(true);
    if (token === undefined) {
      return false;
    }
    const folder = await pickDriveFolder(pickerOptions(token, "drive.saveTitle"), googleAuth.lastFolder ?? undefined).catch(() => undefined);
    if (folder === undefined) {
      return false;
    }
    googleAuth.rememberFolder(folder.id);
    const fileName = fileNameFor(sheetStore.sheet.name, "sheet");
    const created = await createDriveFile(token, fileName, folder.id).catch(() => undefined);
    if (created === undefined) {
      toasts.showError(i18n.global.t("drive.createFailed"));
      return false;
    }
    recent.rememberFile({ kind: "drive", id: created.id, name: sheetStore.sheet.name, fileName, usedAt: Date.now() });
    return saveTo({ kind: "drive", id: created.id }, created.revision);
  }

  function pickerOptions(token: string, titleKey: string): PickerOptions {
    const config = googleAuth.config;
    if (config === undefined) {
      throw new Error("Google Drive is not configured");
    }
    return { token, config, title: i18n.global.t(titleKey), locale: i18n.global.locale.value };
  }

  function saveTo(target: SheetLocation, version?: string) {
    pendingSave.cancel();
    location.value = target;
    recent.setCurrent(target);
    savedSnapshot = "";
    status.value = "unsaved";
    resetFileState(version);
    active = true;
    return write(true);
  }

  async function idForHandle(handle: FileSystemFileHandle) {
    for (const file of recent.files) {
      if (file.kind !== "disk") {
        continue;
      }
      const known = await readFileHandle(file.id);
      if (known !== undefined && (await known.isSameEntry(handle))) {
        return file.id;
      }
    }
    return crypto.randomUUID();
  }

  async function resolveConflict() {
    const target = location.value;
    if (target === null || target.kind === "browser") {
      return false;
    }
    const choice = await ask<ConflictChoice>("file-conflict");
    if (!sameLocation(target, location.value)) {
      return false;
    }
    if (choice === "overwrite") {
      conflict = false;
      savedVersion = undefined;
      return write(true);
    }
    if (choice === "load") {
      return loadLatest(target, true);
    }
    if (choice === "copy") {
      return saveToNewFile(target.kind);
    }
    return false;
  }

  async function loadLatest(target: SheetLocation & { kind: FileLocationKind }, askPermission: boolean) {
    const result = await readSheetAt(target, askPermission);
    if (!result.ok) {
      failOpening(result.error);
      return false;
    }
    if (!sameLocation(target, location.value)) {
      return false;
    }
    editor.finishEditing();
    pendingSave.cancel();
    sheetStore.replace(result.sheet);
    history.commit();
    savedSnapshot = history.committed;
    status.value = "saved";
    resetFileState(result.version);
    await discardDraft();
    toasts.show({ message: i18n.global.t(`savedFile.loadedLatest.${target.kind}`), icon: LOADED_LATEST_ICONS[target.kind] });
    return true;
  }

  async function refreshFromDrive() {
    const target = location.value;
    if (target?.kind !== "drive" || reopening.value !== null || hasUnsavedChanges()) {
      return;
    }
    const token = googleAuth.validToken();
    if (token === undefined) {
      return;
    }
    const info = await driveFileInfo(token, target.id).catch(() => undefined);
    if (info === undefined || info.revision === savedVersion || hasUnsavedChanges() || !sameLocation(target, location.value)) {
      return;
    }
    await loadLatest(target, false);
  }

  function retrySaving() {
    if (location.value !== null && status.value === "error" && !conflict && !fileMissing) {
      void autosave();
    }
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
    const recentFiles = recent.files
      .filter((file) => file.kind !== "drive" || canUseDrive)
      .map((file): OpenableSheet => ({
        location: { kind: file.kind, id: file.id },
        name: file.name,
        fileName: file.fileName,
        usedAt: file.usedAt,
      }));
    openable.value = [...browserSheets, ...recentFiles].toSorted((a, b) => b.usedAt - a.usedAt);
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
    await showOpened(result, target);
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
    await showOpened(result, { kind: "disk", id });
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

  async function openFromDrive() {
    if (!(await leaveCurrent())) {
      return;
    }
    const token = await googleAuth.accessToken(true);
    if (token === undefined) {
      return;
    }
    dialogs.close();
    const picked = await pickDriveSheet(pickerOptions(token, "drive.openTitle")).catch(() => undefined);
    if (picked === undefined) {
      return;
    }
    const target: SheetLocation = { kind: "drive", id: picked.id };
    const result = await readSheetAt(target, false);
    if (!result.ok) {
      failOpening(result.error);
      return;
    }
    await showOpened(result, target);
  }

  function failOpening(error: OpenError) {
    toasts.showError(openErrorMessage(error));
  }

  async function reopenFile() {
    const file = reopening.value;
    if (file === null) {
      return;
    }
    const target: SheetLocation = { kind: file.kind, id: file.id };
    const result = await readSheetAt(target, true);
    if (!result.ok) {
      failOpening(result.error);
      return;
    }
    await showOpened(result, target);
  }

  async function removeOpenable(target: SheetLocation) {
    if (sameLocation(target, location.value)) {
      return;
    }
    if (target.kind === "browser") {
      await deleteBrowserSheet(target.id);
    } else {
      recent.forgetFile(target.kind, target.id);
      if (target.kind === "disk") {
        await deleteFileHandle(target.id);
      }
    }
    await refreshOpenable();
  }

  async function downloadCopy() {
    editor.finishEditing();
    downloadText(fileNameFor(sheetStore.sheet.name, "sheet"), await sheetText(sheetStore.sheet, true));
  }

  async function signOutOfDrive() {
    await flush();
    await googleAuth.signOut();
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
    canUseDrive,
    start,
    showDevSheet,
    newSheet,
    save,
    saveAs,
    showOpenDialog,
    openSheet,
    openFile,
    openFromDrive,
    reopenFile,
    removeOpenable,
    downloadCopy,
    signOutOfDrive,
    refreshFromDrive,
    retrySaving,
    answer,
    hasUnsavedChanges,
    flush,
  };
});

function openErrorMessage(error: OpenError) {
  return i18n.global.t(`sheetFile.errors.${error.code}`, "version" in error ? { version: error.version } : {});
}
