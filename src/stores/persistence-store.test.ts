import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

import { createSheet } from "@/model/sheet";
import { serializeSheet } from "@/model/sheet-file";
import type { BrowserSheet } from "@/persistence/browser-sheets";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
import { useHistoryStore } from "@/stores/history-store";
import { SAVE_DELAY, usePersistenceStore } from "@/stores/persistence-store";
import { useRecentStore } from "@/stores/recent-store";
import { useSettingsStore } from "@/stores/settings-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

const fake = vi.hoisted(() => ({
  browser: new Map<string, BrowserSheet>(),
  draft: undefined as string | undefined,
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
  writeDraft: async (text: string) => {
    fake.draft = text;
  },
  clearDraft: async () => {
    fake.draft = undefined;
  },
  readFileHandle: async () => undefined,
  writeFileHandle: async () => undefined,
  deleteFileHandle: async () => undefined,
}));

vi.mock("@/persistence/disk-files", () => ({
  supportsFileSystemAccess: () => false,
  fileNameFor: (name: string) => `${name}.sheet.json`,
  downloadText: vi.fn(),
  pickFileToOpen: async () => undefined,
  pickFileToSave: async () => undefined,
  pickFileWithInput: async () => undefined,
  hasFilePermission: async () => false,
  readFileText: async () => "",
  writeFileText: async () => undefined,
}));

function storeBrowserSheet(name: string) {
  const sheet = createSheet("Page 1");
  sheet.name = name;
  fake.browser.set(name, { id: name, name, text: serializeSheet(sheet), usedAt: 1 });
  return sheet;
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

function renameInDialog(name: string) {
  useDialogStore().open({ kind: "sheet-settings" });
  useSheetStore().rename(name);
}

describe("persistence store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers();
    fake.browser.clear();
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
    expect(fake.draft).toContain("Character");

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

  it("saves nothing of an open dialog session, only what it commits", async () => {
    storeBrowserSheet("Spells");
    useRecentStore().setCurrent({ kind: "browser", id: "Spells" });
    const { persistence, dialogs } = await startedStore();

    renameInDialog("In dialog");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(fake.browser.get("Spells")?.name).toBe("Spells");
    expect(persistence.status).toBe("saved");
    expect(persistence.hasUnsavedChanges()).toBe(true);

    dialogs.done();
    await nextTick();
    expect(persistence.status).toBe("unsaved");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(fake.browser.get("Spells")?.name).toBe("In dialog");
    expect(persistence.hasUnsavedChanges()).toBe(false);
  });

  it("keeps no draft of a discarded dialog session", async () => {
    const { dialogs } = await startedStore();
    renameInDialog("In dialog");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(fake.draft).toBeUndefined();
    dialogs.discardChanges();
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
});
