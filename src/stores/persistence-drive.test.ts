import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

import { createSheet } from "@/model/sheet";
import { serializeSheet } from "@/model/sheet-file";
import type { Draft } from "@/persistence/local-state";
import { useDialogStore } from "@/stores/dialog-store";
import { useEditorStore } from "@/stores/editor-store";
import { useGoogleAuthStore } from "@/stores/google-auth-store";
import { useHistoryStore } from "@/stores/history-store";
import { SAVE_DELAY, usePersistenceStore } from "@/stores/persistence-store";
import { useRecentStore } from "@/stores/recent-store";
import { useSettingsStore } from "@/stores/settings-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

interface FakeDriveFile {
  name: string;
  text: string;
  revision: number;
  folder?: string;
}

const HOUR = 3_600_000;

const fake = vi.hoisted(() => ({
  drive: new Map<string, FakeDriveFile>(),
  draft: undefined as Draft | undefined,
  offline: false,
  tokenRequests: 0,
}));

vi.mock("@/persistence/browser-sheets", () => ({
  listBrowserSheets: async () => [],
  readBrowserSheet: async () => undefined,
  writeBrowserSheet: async () => undefined,
  touchBrowserSheet: async () => undefined,
  deleteBrowserSheet: async () => undefined,
}));

vi.mock("@/persistence/local-state", () => ({
  readDraft: async () => fake.draft,
  writeDraft: async (draft: Draft) => {
    fake.draft = structuredClone(draft);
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
  isMissingFileError: () => false,
}));

vi.mock("@/persistence/google-config", () => ({
  googleConfig: () => ({ clientId: "client", apiKey: "key", appId: "app" }),
}));

vi.mock("@/persistence/google-identity", () => ({
  requestGoogleToken: async () => {
    fake.tokenRequests += 1;
    return { accessToken: "fresh", expiresAt: Date.now() + 3_600_000 };
  },
  revokeGoogleToken: async () => undefined,
}));

vi.mock("@/persistence/google-picker", () => ({
  pickDriveFolder: async () => ({ id: "folder", name: "Sheets" }),
  pickDriveSheet: async () => undefined,
}));

vi.mock("@/persistence/google-drive", async (importOriginal) => {
  const { DriveError } = await importOriginal<typeof import("@/persistence/google-drive")>();
  const fileOf = (id: string) => {
    if (fake.offline) {
      throw new DriveError("unreachable");
    }
    const file = fake.drive.get(id);
    if (file === undefined) {
      throw new DriveError("notFound");
    }
    return file;
  };
  return {
    DriveError,
    driveFileInfo: async (_token: string, id: string) => {
      const file = fileOf(id);
      return { name: file.name, revision: String(file.revision) };
    },
    readDriveFile: async (_token: string, id: string) => {
      const file = fileOf(id);
      return { name: file.name, revision: String(file.revision), text: file.text };
    },
    createDriveFile: async (_token: string, name: string, folder: string) => {
      const id = `file-${fake.drive.size + 1}`;
      fake.drive.set(id, { name, text: "", revision: 1, folder });
      return { id, revision: "1" };
    },
    updateDriveFile: async (_token: string, id: string, text: string) => {
      const file = fileOf(id);
      file.text = text;
      file.revision += 1;
      return String(file.revision);
    },
    driveUserEmail: async () => "someone@example.com",
  };
});

function sheetText(name: string) {
  const sheet = createSheet("Page 1");
  sheet.name = name;
  return serializeSheet(sheet);
}

function storeDriveFile(id: string, name: string) {
  fake.drive.set(id, { name: `${name}.sheet.json`, text: sheetText(name), revision: 1 });
  const recent = useRecentStore();
  recent.rememberFile({ kind: "drive", id, name, fileName: `${name}.sheet.json`, usedAt: 1 });
  recent.setCurrent({ kind: "drive", id });
}

function changeElsewhere(id: string, name: string) {
  const file = fake.drive.get(id);
  if (file !== undefined) {
    fake.drive.set(id, { ...file, text: sheetText(name), revision: file.revision + 1 });
  }
}

function signIn(expiresIn = HOUR) {
  useGoogleAuthStore().token = { accessToken: "token", expiresAt: Date.now() + expiresIn };
}

async function startedStore() {
  const persistence = usePersistenceStore();
  await persistence.start();
  return { persistence, sheet: useSheetStore(), dialogs: useDialogStore() };
}

async function restartedStore() {
  const recentState = JSON.parse(JSON.stringify(useRecentStore().$state)) as ReturnType<typeof useRecentStore>["$state"];
  const token = useGoogleAuthStore().token;
  setActivePinia(createPinia());
  useRecentStore().$patch(recentState);
  useGoogleAuthStore().token = token;
  return startedStore();
}

async function editAndWait(name: string) {
  useEditorStore().renameSheet(name);
  await nextTick();
  await vi.advanceTimersByTimeAsync(SAVE_DELAY);
}

async function answerNextQuestion(kind: string, answer: string | undefined) {
  await vi.waitFor(() => expect(useDialogStore().current?.kind).toBe(kind));
  usePersistenceStore().answer(answer);
}

describe("persistence store with Google Drive", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers();
    fake.drive.clear();
    fake.draft = undefined;
    fake.offline = false;
    fake.tokenRequests = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves a new sheet into the chosen Drive folder and autosaves it there", async () => {
    signIn();
    const { persistence } = await startedStore();
    useEditorStore().renameSheet("Character");
    const saving = persistence.saveAs();
    await answerNextQuestion("save-target", "drive");
    expect(await saving).toBe(true);

    expect(persistence.location).toEqual({ kind: "drive", id: "file-1" });
    expect(persistence.status).toBe("saved");
    expect(fake.drive.get("file-1")).toMatchObject({ name: "Character.sheet.json", folder: "folder" });
    expect(fake.drive.get("file-1")?.text).toContain("Character");
    expect(useGoogleAuthStore().lastFolder).toBe("folder");
    expect(useRecentStore().findFile("drive", "file-1")?.name).toBe("Character");

    await editAndWait("Hero");
    expect(persistence.status).toBe("saved");
    expect(fake.drive.get("file-1")?.text).toContain("Hero");
  });

  it("reopens a Drive sheet at start while its access is valid", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    const { persistence, sheet } = await startedStore();
    expect(persistence.location).toEqual({ kind: "drive", id: "spells" });
    expect(sheet.sheet.name).toBe("Spells");
    expect(persistence.reopening).toBeNull();
  });

  it("asks to sign in again before reopening a Drive sheet whose access expired", async () => {
    storeDriveFile("spells", "Spells");
    const { persistence, sheet } = await startedStore();
    expect(persistence.reopening).toMatchObject({ kind: "drive", id: "spells" });
    expect(fake.tokenRequests).toBe(0);

    await persistence.reopenFile();
    expect(fake.tokenRequests).toBe(1);
    expect(persistence.reopening).toBeNull();
    expect(sheet.sheet.name).toBe("Spells");
    expect(persistence.status).toBe("saved");
  });

  it("asks before overwriting a change made elsewhere and overwrites on request", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    const { persistence } = await startedStore();
    changeElsewhere("spells", "Theirs");

    await editAndWait("Mine");
    await vi.waitFor(() => expect(useDialogStore().current?.kind).toBe("file-conflict"));
    expect(persistence.status).toBe("error");
    expect(fake.drive.get("spells")?.text).toContain("Theirs");

    persistence.answer("overwrite");
    await vi.waitFor(() => expect(persistence.status).toBe("saved"));
    expect(fake.drive.get("spells")?.text).toContain("Mine");
  });

  it("does not autosave again while a conflict is unanswered", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    const { persistence } = await startedStore();
    changeElsewhere("spells", "Theirs");
    await editAndWait("Mine");
    await answerNextQuestion("file-conflict", undefined);

    await editAndWait("Mine again");
    expect(useDialogStore().current).toBeNull();
    expect(persistence.status).toBe("error");
    expect(fake.drive.get("spells")?.text).toContain("Theirs");
  });

  it("loads the Drive version on request, as an undoable step", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    const { persistence, sheet } = await startedStore();
    changeElsewhere("spells", "Theirs");
    await editAndWait("Mine");
    await answerNextQuestion("file-conflict", "load");

    await vi.waitFor(() => expect(sheet.sheet.name).toBe("Theirs"));
    expect(persistence.status).toBe("saved");
    expect(useHistoryStore().canUndo).toBe(true);
  });

  it("saves a copy into a new Drive file on request", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    const { persistence } = await startedStore();
    changeElsewhere("spells", "Theirs");
    await editAndWait("Mine");
    await answerNextQuestion("file-conflict", "copy");

    await vi.waitFor(() => expect(persistence.location).toEqual({ kind: "drive", id: "file-2" }));
    await vi.waitFor(() => expect(persistence.status).toBe("saved"));
    expect(fake.drive.get("file-2")?.text).toContain("Mine");
    expect(fake.drive.get("spells")?.text).toContain("Theirs");
  });

  it("turns saving into Save as when the Drive file is gone", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    const { persistence } = await startedStore();
    fake.drive.delete("spells");

    await editAndWait("Mine");
    expect(persistence.status).toBe("error");
    expect(useDialogStore().current).toBeNull();

    const saving = persistence.save();
    await answerNextQuestion("save-target", undefined);
    expect(await saving).toBe(false);
  });

  it("pauses autosave when the access expired and renews it when saving by hand", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    const { persistence } = await startedStore();
    signIn(30_000);

    await editAndWait("Mine");
    expect(persistence.status).toBe("error");
    expect(fake.tokenRequests).toBe(0);
    expect(fake.drive.get("spells")?.text).toContain("Spells");

    expect(await persistence.save()).toBe(true);
    expect(fake.tokenRequests).toBe(1);
    expect(persistence.status).toBe("saved");
    expect(fake.drive.get("spells")?.text).toContain("Mine");
  });

  it("retries a failed save when the device is back online", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    const { persistence } = await startedStore();
    fake.offline = true;

    await editAndWait("Mine");
    expect(persistence.status).toBe("error");

    fake.offline = false;
    persistence.retrySaving();
    await vi.waitFor(() => expect(persistence.status).toBe("saved"));
    expect(fake.drive.get("spells")?.text).toContain("Mine");
  });

  it("loads a newer Drive version when the tab is shown again without unsaved changes", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    const { persistence, sheet } = await startedStore();
    changeElsewhere("spells", "Theirs");

    await persistence.refreshFromDrive();
    expect(sheet.sheet.name).toBe("Theirs");
    expect(persistence.status).toBe("saved");
    expect(useHistoryStore().canUndo).toBe(true);
  });

  it("keeps unsaved changes when the tab is shown again", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    useSettingsStore().setAutosave(false);
    const { persistence, sheet } = await startedStore();
    changeElsewhere("spells", "Theirs");
    useEditorStore().renameSheet("Mine");
    await nextTick();

    await persistence.refreshFromDrive();
    expect(sheet.sheet.name).toBe("Mine");
    expect(persistence.status).toBe("unsaved");
  });

  it("keeps the Drive sheet open after signing out, and saving then asks to sign in", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    const { persistence } = await startedStore();
    await persistence.signOutOfDrive();
    expect(useGoogleAuthStore().token).toBeNull();
    expect(persistence.location).toEqual({ kind: "drive", id: "spells" });

    await editAndWait("Mine");
    expect(persistence.status).toBe("error");
    expect(await persistence.save()).toBe(true);
    expect(fake.tokenRequests).toBe(1);
  });
  it("restores changes that could not be saved while offline and saves them on start", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    await startedStore();
    fake.offline = true;
    await editAndWait("Mine");
    expect(fake.draft).toMatchObject({ location: { kind: "drive", id: "spells" }, version: "1" });

    fake.offline = false;
    const { persistence, sheet } = await restartedStore();
    expect(sheet.sheet.name).toBe("Mine");
    expect(useToastStore().toasts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(persistence.status).toBe("saved");
    expect(fake.drive.get("spells")?.text).toContain("Mine");
    expect(fake.draft).toBeUndefined();
  });

  it("asks before saving restored changes over a Drive file that was changed since", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    await startedStore();
    fake.offline = true;
    await editAndWait("Mine");
    fake.offline = false;
    changeElsewhere("spells", "Theirs");

    const { sheet } = await restartedStore();
    expect(sheet.sheet.name).toBe("Mine");
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    await answerNextQuestion("file-conflict", "load");
    await vi.waitFor(() => expect(sheet.sheet.name).toBe("Theirs"));
    expect(fake.draft).toBeUndefined();
  });

  it("keeps the restored changes until the sheet is opened again after signing in", async () => {
    storeDriveFile("spells", "Spells");
    signIn();
    await startedStore();
    fake.offline = true;
    await editAndWait("Mine");
    fake.offline = false;
    useGoogleAuthStore().token = null;

    const { persistence, sheet } = await restartedStore();
    expect(persistence.reopening).not.toBeNull();
    expect(fake.draft?.text).toContain("Mine");

    await persistence.reopenFile();
    expect(sheet.sheet.name).toBe("Mine");
    expect(persistence.status).toBe("unsaved");
    expect(useToastStore().toasts).toHaveLength(1);
  });
});
