import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fileIdOf } from "@/model/files";
import { MAX_ICON_BYTES, svgBlob } from "@/model/sheet-icons";
import { useHistoryStore } from "@/stores/history-store";
import { useIconStore } from "@/stores/icon-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

const SHIELD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2 4 6v6c0 5 8 10 8 10s8-5 8-10V6z"/></svg>';
const STAR = '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>\n';

vi.mock("@/persistence/stored-files", () => {
  const files = new Map<string, unknown>();
  return {
    readStoredFile: (id: string) => Promise.resolve(files.get(id)),
    writeStoredFile: (id: string, file: unknown) => Promise.resolve(void files.set(id, file)),
    touchStoredFiles: () => Promise.resolve(),
    staleStoredFileIds: () => Promise.resolve([]),
    deleteStoredFiles: () => Promise.resolve(),
  };
});

const SHIELD_FILE = await fileIdOf(svgBlob(SHIELD));
const STAR_FILE = await fileIdOf(svgBlob(STAR.trim()));

function svgFile(name: string, content = SHIELD) {
  return new File([content], name, { type: "image/svg+xml" });
}

function setup() {
  return { sheet: useSheetStore(), icons: useIconStore(), history: useHistoryStore(), script: useScriptStore(), toasts: useToastStore() };
}

function addText(sheet: ReturnType<typeof useSheetStore>, content: string) {
  const text = sheet.addElement(sheet.pages[0]?.id ?? "", "text", { x: 0, y: 0 });
  sheet.updateElement(text?.id ?? "", { content });
  return text?.id ?? "";
}

describe("icon store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("adds a picked file with a key from its file name as one undo step", async () => {
    const { sheet, icons, history } = setup();
    await icons.add(svgFile("Tower Shield.svg"));
    expect(icons.isEditing).toBe(true);
    expect(icons.isAdding).toBe(true);
    expect(icons.key).toBe("tower_shield");
    icons.save();
    expect(sheet.icons).toEqual([{ key: "tower_shield", file: SHIELD_FILE }]);
    expect(icons.isEditing).toBe(false);
    history.undo();
    expect(sheet.icons).toEqual([]);
  });

  it("takes the key of an unknown icon it is added for", async () => {
    const { sheet, icons } = setup();
    await icons.add(svgFile("anything.svg"), "aura");
    icons.save();
    expect(sheet.findIcon("aura")).toBeDefined();
  });

  it("keeps built-in and taken keys free", async () => {
    const { icons } = setup();
    await icons.add(svgFile("heart.svg"));
    expect(icons.key).toBe("heart_2");
    icons.key = "sword";
    expect(icons.keyProblem).toBe("builtIn");
    icons.save();
    expect(icons.isEditing).toBe(true);
    icons.key = "";
    expect(icons.keyProblem).toBe("required");
  });

  it("rejects files that are no SVG or too large, with an error toast", async () => {
    const { sheet, icons, toasts } = setup();
    await icons.add(svgFile("photo.svg", "not an image"));
    await icons.add(svgFile("huge.svg", `<svg>${"x".repeat(MAX_ICON_BYTES)}</svg>`));
    expect(icons.isEditing).toBe(false);
    expect(sheet.icons).toEqual([]);
    expect(toasts.toasts.map((toast) => toast.message)).toEqual(["photo.svg is not an SVG file", "huge.svg is larger than 100 KB"]);
  });

  it("adds every valid dropped file at once, with unique keys, as one undo step", async () => {
    const { sheet, icons, history, toasts } = setup();
    const added = await icons.addFiles([
      svgFile("aura.svg", STAR),
      svgFile("notes.txt", "hello"),
      svgFile("aura.svg"),
      svgFile("2 swords.svg"),
      svgFile("star.svg"),
    ]);
    expect(added).toEqual(["aura", "aura_2", "icon_2_swords", "star_2"]);
    expect(sheet.icons.map((icon) => icon.key)).toEqual(added);
    expect(sheet.findIcon("aura")?.file).toBe(STAR_FILE);
    expect(toasts.toasts).toHaveLength(1);
    history.undo();
    expect(sheet.icons).toEqual([]);
  });

  it("renames an icon with every reference and replaces its file, keeping the key", async () => {
    const { sheet, icons, history } = setup();
    sheet.addIcons([{ key: "shield_2", file: SHIELD_FILE }]);
    const textId = addText(sheet, "${#icon.shield_2} Block");
    history.commit();

    icons.edit("shield_2");
    icons.key = "bulwark";
    icons.save();
    expect(sheet.findElement(textId)).toMatchObject({ content: "${#icon.bulwark} Block" });
    expect(history.canUndo).toBe(true);

    icons.edit("bulwark");
    await icons.replaceFile(svgFile("star.svg", STAR));
    icons.save();
    expect(sheet.icons).toEqual([{ key: "bulwark", file: STAR_FILE }]);

    history.undo();
    history.undo();
    expect(sheet.icons).toEqual([{ key: "shield_2", file: SHIELD_FILE }]);
    expect(sheet.findElement(textId)).toMatchObject({ content: "${#icon.shield_2} Block" });
  });

  it("asks before removing a used icon", () => {
    const { sheet, icons } = setup();
    sheet.addIcons([{ key: "aura", file: SHIELD_FILE }]);
    addText(sheet, "${#icon.aura}");

    icons.edit("aura");
    expect(icons.editedUses).toHaveLength(1);
    icons.remove();
    expect(icons.confirmingRemoval).toBe(true);
    icons.confirmRemove();
    expect(sheet.icons).toEqual([]);
    expect(icons.isEditing).toBe(false);
  });

  it("moves custom icons as undo steps", () => {
    const { sheet, icons, history } = setup();
    sheet.addIcons([
      { key: "a", file: SHIELD_FILE },
      { key: "b", file: STAR_FILE },
    ]);
    history.commit();
    icons.move("b", 0);
    expect(sheet.icons.map((icon) => icon.key)).toEqual(["b", "a"]);
    history.undo();
    expect(sheet.icons.map((icon) => icon.key)).toEqual(["a", "b"]);
  });

  it("knows the image of built-in and custom icons and their unknown references", async () => {
    const { sheet, icons, script } = setup();
    sheet.addIcons([{ key: "aura", file: SHIELD_FILE }]);
    const textId = addText(sheet, "${#icon.heart} ${#icon.aura} ${#icon.nope}");
    expect(icons.imageOf("heart")).toMatch(/^url\("data:image\/svg\+xml,/);
    icons.imageOf("aura");
    await vi.waitFor(() => expect(icons.imageOf("aura")).toMatch(/^url\("blob:/));
    expect(icons.imageOf("nope")).toBeUndefined();
    expect(script.unknownResources.icon).toMatchObject([{ key: "nope", uses: [{ elementId: textId }] }]);
    expect(script.errorsOf(textId)).toMatchObject([{ code: "unknownResource", params: { tab: "icon", key: "nope" } }]);
  });
});
