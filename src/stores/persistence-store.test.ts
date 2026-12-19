import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

import { createSheet } from "@/model/sheet";
import { serializeSheet } from "@/model/sheet-file";
import type { BrowserSheet } from "@/persistence/browser-sheets";
import type { Draft } from "@/persistence/local-state";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
import { useHistoryStore } from "@/stores/history-store";
import { SAVE_DELAY, usePersistenceStore } from "@/stores/persistence-store";
import { useRecentStore } from "@/stores/recent-store";
import { useSettingsStore } from "@/stores/settings-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

interface FakeDiskFile {
  name: string;
  text: string;
  modified: number;
  isSameEntry: (other: unknown) => Promise<boolean>;
}

function diskFile(name: string, text: string): FakeDiskFile {
  const file: FakeDiskFile = { name, text, modified: 1, isSameEntry: async (other) => other === file };
  return file;
}

const fake = vi.hoisted(() => ({
  browser: new Map<string, BrowserSheet>(),
  disk: new Map<string, FakeDiskFile>(),
  picked: undefined as FakeDiskFile | undefined,
  draft: undefined as Draft | undefined,
  failWrites: false,
}));

vi.mock("@/persistence/browser-sheets", () => ({
  listBrowserSheets: async () => [...fake.browser.values()].map(({ id, name, usedAt }) => ({ id, name, usedAt })),
  readBrowserSheet: async (id: string) => fake.browser.get(id)?.text,
  writeBrowserSheet: async (sheet: BrowserSheet) => {
    if (fake.failWrites) {
      throw new Error("Quota exceeded");
    }
    fake.browser.set(sheet.id, sheet);
  },
  touchBrowserSheet: async (id: string, usedAt: number) => {
    const sheet = fake.browser.get(id);
    if (sheet !== undefined) {
      fake.browser.set(id, { ...sheet, usedAt });
    }
  },
  deleteBrowserSheet: async (id: string) => {
    fake.browser.delete(id);
  },
}));

vi.mock("@/persistence/local-state", () => ({
  readDraft: async () => fake.draft,
  writeDraft: async (draft: Draft) => {
    fake.draft = structuredClone(draft);
  },
  clearDraft: async () => {
    fake.draft = undefined;
  },
  readFileHandle: async (id: string) => fake.disk.get(id),
  writeFileHandle: async (id: string, handle: FakeDiskFile) => {
    fake.disk.set(id, handle);
  },
  deleteFileHandle: async (id: string) => {
    fake.disk.delete(id);
  },
}));

vi.mock("@/persistence/disk-files", () => ({
  supportsFileSystemAccess: () => true,
  fileNameFor: (name: string) => `${name}.sheet.json`,
  downloadText: vi.fn(),
  pickFileToOpen: async () => undefined,
  pickFileToSave: async () => fake.picked,
  pickFileWithInput: async () => undefined,
  hasFilePermission: async () => true,
  isMissingFileError: () => false,
  readFileText: async (file: FakeDiskFile) => ({ text: file.text, version: String(file.modified) }),
  fileVersion: async (file: FakeDiskFile) => String(file.modified),
  writeFileText: async (file: FakeDiskFile, text: string) => {
    if (fake.failWrites) {
      throw new Error("Disk full");
    }
    file.text = text;
    file.modified += 1;
    return String(file.modified);
  },
}));

function storeBrowserSheet(name: string) {
  const sheet = createSheet("Page 1");
  sheet.name = name;
  fake.browser.set(name, { id: name, name, text: serializeSheet(sheet), usedAt: 1 });
  return sheet;
}

function storeDiskFile(id: string, name: string) {
  const sheet = createSheet("Page 1");
  sheet.name = name;
  fake.disk.set(id, diskFile(`${name}.sheet.json`, serializeSheet(sheet)));
  const recent = useRecentStore();
  recent.rememberFile({ kind: "disk", id, name, fileName: `${name}.sheet.json`, usedAt: 1 });
  recent.setCurrent({ kind: "disk", id });
}

function changeOnDisk(id: string, name: string) {
  const file = fake.disk.get(id)!;
  const sheet = createSheet("Page 1");
  sheet.name = name;
  file.text = serializeSheet(sheet);
  file.modified += 1;
}

async function editAndWait(name: string) {
  useEditorStore().renameSheet(name);
  await nextTick();
  await vi.advanceTimersByTimeAsync(SAVE_DELAY);
}

async function restartedStore() {
  const recentState = JSON.parse(JSON.stringify(useRecentStore().$state)) as ReturnType<typeof useRecentStore>["$state"];
  setActivePinia(createPinia());
  useRecentStore().$patch(recentState);
  return startedStore();
}

async function startedStore() {
  const persistence = usePersistenceStore();
  await persistence.start();
  return { persistence, sheet: useSheetStore(), dialogs: useDialogStore(), recent: useRecentStore() };
}

async function answerNextQuestion(answer: string | undefined) {
  await vi.waitFor(() => expect(useDialogStore().current).not.toBeNull());
  usePersistenceStore().answer(answer);
}

function renameWithoutCommit(name: string) {
  useSheetStore().rename(name);
}

describe("persistence store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers();
    fake.browser.clear();
    fake.disk.clear();
    fake.picked = undefined;
    fake.draft = undefined;
    fake.failWrites = false;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts with a blank draft when nothing is stored", async () => {
    const { persistence, sheet } = await startedStore();
    expect(persistence.ready).toBe(true);
    expect(persistence.status).toBe("draft");
    expect(persistence.location).toBeNull();
    expect(sheet.elements).toEqual([]);
  });

  it("keeps an edited draft and restores it", async () => {
    await startedStore();
    useEditorStore().renameSheet("Character");
    await nextTick();
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(fake.draft).toMatchObject({ location: null });
    expect(fake.draft?.text).toContain("Character");

    setActivePinia(createPinia());
    const restored = await startedStore();
    expect(restored.sheet.sheet.name).toBe("Character");
    expect(restored.persistence.status).toBe("draft");
  });

  it("saves to the browser, then autosaves changes", async () => {
    const { persistence, recent } = await startedStore();
    useEditorStore().renameSheet("Character");
    const saving = persistence.saveAs();
    await answerNextQuestion("browser");
    expect(await saving).toBe(true);

    expect(persistence.status).toBe("saved");
    expect(persistence.location?.kind).toBe("browser");
    expect(recent.current).toEqual(persistence.location);
    expect([...fake.browser.values()].map((stored) => stored.name)).toEqual(["Character"]);
    expect(fake.draft).toBeUndefined();

    useEditorStore().renameSheet("Hero");
    await nextTick();
    expect(persistence.status).toBe("unsaved");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(persistence.status).toBe("saved");
    expect([...fake.browser.values()].map((stored) => stored.name)).toEqual(["Hero"]);
  });

  it("saves nothing uncommitted, only what is committed", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    const { persistence } = await startedStore();

    renameWithoutCommit("Previewed");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(fake.browser.get("Spells")?.name).toBe("Spells");
    expect(persistence.status).toBe("saved");
    expect(persistence.hasUnsavedChanges()).toBe(true);

    useHistoryStore().commit();
    await nextTick();
    expect(persistence.status).toBe("unsaved");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(fake.browser.get("Spells")?.name).toBe("Previewed");
    expect(persistence.hasUnsavedChanges()).toBe(false);
  });

  it("keeps no draft of a discarded preview", async () => {
    await startedStore();
    renameWithoutCommit("Previewed");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(fake.draft).toBeUndefined();
    useEditorStore().discardPreview();
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(fake.draft).toBeUndefined();
  });

  it("saves undo and redo steps", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    await startedStore();
    useEditorStore().renameSheet("Changed");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(fake.browser.get("Spells")?.name).toBe("Changed");

    useHistoryStore().undo();
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(fake.browser.get("Spells")?.name).toBe("Spells");
  });

  it("does not autosave when autosave is off, but saves by hand", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    const { persistence } = await startedStore();
    useSettingsStore().setAutosave(false);

    useEditorStore().renameSheet("Changed");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(persistence.status).toBe("unsaved");
    expect(fake.browser.get("Spells")?.name).toBe("Spells");
    expect(persistence.hasUnsavedChanges()).toBe(true);

    await persistence.save();
    expect(persistence.status).toBe("saved");
    expect(fake.browser.get("Spells")?.name).toBe("Changed");
  });

  it("saves pending changes when autosave is turned on again", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    const { persistence } = await startedStore();
    const settings = useSettingsStore();
    settings.setAutosave(false);
    useEditorStore().renameSheet("Changed");
    await nextTick();

    settings.setAutosave(true);
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(persistence.status).toBe("saved");
    expect(fake.browser.get("Spells")?.name).toBe("Changed");
  });

  it("asks before leaving unsaved changes when autosave is off", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    const { persistence, sheet } = await startedStore();
    useSettingsStore().setAutosave(false);
    useEditorStore().renameSheet("Changed");
    await nextTick();

    const leaving = persistence.newSheet();
    await answerNextQuestion("save");
    await leaving;
    expect(fake.browser.get("Spells")?.name).toBe("Changed");
    expect(sheet.sheet.name).toBe("");
  });

  it("restores the last browser sheet on start", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    const { persistence, sheet } = await startedStore();
    expect(sheet.sheet.name).toBe("Spells");
    expect(persistence.status).toBe("saved");
  });

  it("shows an error status when writing fails", async () => {
    const { persistence, sheet } = await startedStore();
    fake.failWrites = true;
    const saving = persistence.saveAs();
    await answerNextQuestion("browser");
    expect(await saving).toBe(false);
    expect(persistence.status).toBe("error");
    expect(persistence.hasUnsavedChanges()).toBe(true);
    expect(sheet.sheet.name).toBe("");
  });

  it("asks before leaving an edited draft and keeps it when cancelled", async () => {
    const { persistence, sheet } = await startedStore();
    useEditorStore().renameSheet("Unsaved");
    await nextTick();

    const cancelled = persistence.newSheet();
    await answerNextQuestion(undefined);
    await cancelled;
    expect(sheet.sheet.name).toBe("Unsaved");

    const discarded = persistence.newSheet();
    await answerNextQuestion("discard");
    await discarded;
    expect(sheet.sheet.name).toBe("");
    expect(fake.draft).toBeUndefined();
  });

  it("asks before leaving a saved sheet whose changes could not be saved", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    const { persistence, sheet } = await startedStore();
    fake.failWrites = true;
    useEditorStore().renameSheet("Changed");
    await nextTick();
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(persistence.status).toBe("error");

    const cancelled = persistence.newSheet();
    await answerNextQuestion(undefined);
    expect(await cancelled).toBeUndefined();
    expect(sheet.sheet.name).toBe("Changed");

    const discarded = persistence.newSheet();
    await answerNextQuestion("discard");
    await discarded;
    expect(fake.browser.get("Spells")?.name).toBe("Spells");
    expect(sheet.sheet.name).toBe("");
  });

  it("leaves a saved sheet without asking when its changes can be saved", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    const { persistence, sheet, dialogs } = await startedStore();
    useEditorStore().renameSheet("Changed");
    await nextTick();
    await persistence.newSheet();
    expect(dialogs.current).toBeNull();
    expect(fake.browser.get("Spells")?.name).toBe("Changed");
    expect(sheet.sheet.name).toBe("");
  });

  it("does not ask when the draft was never edited", async () => {
    const { persistence, dialogs } = await startedStore();
    await persistence.newSheet();
    expect(dialogs.current).toBeNull();
  });

  it("treats closing the question dialog as cancel", async () => {
    const { persistence, sheet, dialogs } = await startedStore();
    useEditorStore().renameSheet("Unsaved");
    await nextTick();
    const leaving = persistence.newSheet();
    await vi.waitFor(() => expect(dialogs.current?.kind).toBe("leave-sheet"));
    dialogs.requestClose();
    await leaving;
    expect(sheet.sheet.name).toBe("Unsaved");
  });

  it("opens browser sheets and reports missing ones", async () => {
    storeBrowserSheet("Inventory");
    const { persistence, sheet } = await startedStore();

    await persistence.openSheet({ kind: "browser", id: "Inventory" });
    expect(sheet.sheet.name).toBe("Inventory");
    expect(persistence.location).toEqual({ kind: "browser", id: "Inventory" });

    await persistence.openSheet({ kind: "browser", id: "Gone" });
    expect(useToastStore().toasts).toMatchObject([{ message: "The sheet no longer exists", tone: "danger" }]);
    expect(sheet.sheet.name).toBe("Inventory");
  });

  it("lists browser sheets by last use and deletes them", async () => {
    storeBrowserSheet("Old");
    storeBrowserSheet("New");
    fake.browser.set("New", { ...fake.browser.get("New")!, usedAt: 5 });
    const { persistence } = await startedStore();

    await persistence.showOpenDialog();
    expect(persistence.openable.map((entry) => entry.name)).toEqual(["New", "Old"]);

    await persistence.removeOpenable({ kind: "browser", id: "Old" });
    expect(persistence.openable.map((entry) => entry.name)).toEqual(["New"]);
  });
  it("keeps the unsaved changes of a saved sheet and restores them on start as one step", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    await startedStore();
    fake.failWrites = true;
    await editAndWait("Changed");
    expect(fake.draft).toMatchObject({ location: { kind: "browser", id: "Spells" } });
    expect(fake.draft?.text).toContain("Changed");

    fake.failWrites = false;
    const { persistence, sheet } = await restartedStore();
    expect(sheet.sheet.name).toBe("Changed");
    expect(persistence.status).toBe("unsaved");
    expect(useToastStore().toasts).toMatchObject([{ message: "Unsaved changes to “Changed” were restored" }]);

    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(persistence.status).toBe("saved");
    expect(fake.browser.get("Spells")?.name).toBe("Changed");
    expect(fake.draft).toBeUndefined();

    useHistoryStore().undo();
    expect(sheet.sheet.name).toBe("Spells");
  });

  it("drops the draft of a saved sheet when its changes are saved or undone", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    const { persistence } = await startedStore();
    useSettingsStore().setAutosave(false);
    await editAndWait("Changed");
    expect(fake.draft?.text).toContain("Changed");

    useHistoryStore().undo();
    await nextTick();
    expect(persistence.status).toBe("saved");
    await vi.waitFor(() => expect(fake.draft).toBeUndefined());

    await editAndWait("Again");
    expect(fake.draft?.text).toContain("Again");
    await persistence.save();
    expect(fake.draft).toBeUndefined();
  });

  it("does not restore the draft of a sheet that is no longer the current one", async () => {
    storeBrowserSheet("Spells");
    storeBrowserSheet("Inventory");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    await startedStore();
    fake.failWrites = true;
    await editAndWait("Changed");

    const opening = usePersistenceStore().openSheet({ kind: "browser", id: "Inventory" });
    await answerNextQuestion("discard");
    await opening;
    expect(fake.draft).toBeUndefined();
  });

  it("shows the unsaved changes of a file that cannot be read as an unsaved sheet", async () => {
    storeDiskFile("notes", "Notes");
    await startedStore();
    fake.failWrites = true;
    await editAndWait("Changed");
    fake.disk.delete("notes");

    const { persistence, sheet } = await restartedStore();
    expect(sheet.sheet.name).toBe("Changed");
    expect(persistence.location).toBeNull();
    expect(persistence.status).toBe("draft");
    expect(fake.draft).toMatchObject({ location: null });
    expect(useToastStore().toasts).toHaveLength(1);
  });

  it("asks before overwriting a file that was changed elsewhere", async () => {
    storeDiskFile("notes", "Notes");
    const { persistence, sheet } = await startedStore();
    changeOnDisk("notes", "Theirs");

    await editAndWait("Mine");
    await vi.waitFor(() => expect(useDialogStore().current?.kind).toBe("file-conflict"));
    expect(persistence.status).toBe("error");
    expect(fake.disk.get("notes")?.text).toContain("Theirs");

    persistence.answer("load");
    await vi.waitFor(() => expect(sheet.sheet.name).toBe("Theirs"));
    expect(persistence.status).toBe("saved");
    expect(fake.draft).toBeUndefined();
  });

  it("saves a copy of a conflicting file into a new file", async () => {
    storeDiskFile("notes", "Notes");
    const { persistence } = await startedStore();
    changeOnDisk("notes", "Theirs");
    fake.picked = diskFile("Copy.sheet.json", "");

    await editAndWait("Mine");
    await answerNextQuestion("copy");
    await vi.waitFor(() => expect(persistence.status).toBe("saved"));
    expect(fake.picked.text).toContain("Mine");
    expect(fake.disk.get("notes")?.text).toContain("Theirs");
  });

  it("asks before writing restored changes over a file that was changed since", async () => {
    storeDiskFile("notes", "Notes");
    await startedStore();
    fake.failWrites = true;
    await editAndWait("Mine");
    fake.failWrites = false;
    changeOnDisk("notes", "Theirs");

    const { persistence, sheet } = await restartedStore();
    expect(sheet.sheet.name).toBe("Mine");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    await vi.waitFor(() => expect(useDialogStore().current?.kind).toBe("file-conflict"));

    persistence.answer("overwrite");
    await vi.waitFor(() => expect(persistence.status).toBe("saved"));
    expect(fake.disk.get("notes")?.text).toContain("Mine");
  });
});
