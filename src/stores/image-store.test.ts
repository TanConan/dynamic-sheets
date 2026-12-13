import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ElementOfType } from "@/model/elements";
import { useHistoryStore } from "@/stores/history-store";
import { useImageStore } from "@/stores/image-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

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

const picker = vi.hoisted(() => ({ next: undefined as File | undefined }));

vi.mock("@/persistence/disk-files", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/persistence/disk-files")>()),
  pickFileWithInput: () => Promise.resolve(picker.next),
}));

vi.mock("@/persistence/image-files", () => ({
  prepareImageFile: async (file: File) =>
    file.name.endsWith(".txt") ? { problem: "unsupported" } : { blob: new Blob([await file.text()], { type: "image/png" }), width: 96, height: 48 },
}));

function imageFile(name: string) {
  return new File([`pixels of ${name}`], name, { type: "image/png" });
}

function setup() {
  const sheet = useSheetStore();
  return { sheet, images: useImageStore(), history: useHistoryStore(), script: useScriptStore(), toasts: useToastStore(), pageId: sheet.pages[0]?.id ?? "" };
}

async function opened(images: ReturnType<typeof useImageStore>, key: string) {
  await vi.waitFor(() => expect(images.key).toBe(key));
  await vi.waitFor(() => expect(images.file).not.toBe(""));
}

function imageElements(sheet: ReturnType<typeof useSheetStore>) {
  return sheet.elements.filter((element): element is ElementOfType<"image"> => element.type === "image");
}

describe("image store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("adds dropped files at once, with keys from their names, as one undo step", async () => {
    const { sheet, images, history, toasts } = setup();
    const added = await images.addFiles([imageFile("Hero.png"), imageFile("notes.txt"), imageFile("hero.png")]);

    expect(added).toEqual(["hero", "hero_2"]);
    expect(sheet.images.map((image) => image.source.kind)).toEqual(["file", "file"]);
    expect(toasts.toasts).toHaveLength(1);
    history.undo();
    expect(sheet.images).toEqual([]);
  });

  it("opens one dialog after another for dropped files and places their elements side by side", async () => {
    const { sheet, images, pageId } = setup();
    images.insertImages(
      [
        { kind: "file", file: imageFile("map.png") },
        { kind: "file", file: imageFile("crest.png") },
      ],
      { kind: "sheet", pageId, position: { x: 2, y: 3 } },
      "sheet",
    );

    await opened(images, "map");
    expect(images.host).toBe("sheet");
    images.description = "Map of the realm";
    images.save();
    await opened(images, "crest");
    images.save();

    expect(images.host).toBeNull();
    expect(imageElements(sheet).map(({ source, x, y, w, h }) => ({ source, x, y, w, h }))).toEqual([
      { source: "#image.map", x: 2, y: 3, w: 5, h: 3 },
      { source: "#image.crest", x: 7, y: 3, w: 5, h: 3 },
    ]);
    expect(sheet.findImage("map")?.description).toBe("Map of the realm");
  });

  it("inserts the images into a textarea at the caret, one after another, and skips a cancelled file", async () => {
    const { sheet, images, pageId } = setup();
    const notes = sheet.addElement(pageId, "textarea", { x: 0, y: 0 });
    sheet.setValue(notes?.id ?? "", "Look: !");
    images.insertImages(
      [
        { kind: "file", file: imageFile("a.png") },
        { kind: "file", file: imageFile("b.png") },
        { kind: "file", file: imageFile("c.png") },
      ],
      { kind: "textarea", elementId: notes?.id ?? "", offset: 6 },
      "sheet",
    );

    await opened(images, "a");
    images.save();
    await opened(images, "b");
    images.cancel();
    await opened(images, "c");
    images.save();

    expect(sheet.values[notes?.id ?? ""]).toBe("Look: ${#image.a}${#image.c}!");
    expect(sheet.images.map((image) => image.key)).toEqual(["a", "c"]);
  });

  it("pastes the address of a cancelled link into a textarea as plain text", async () => {
    const { sheet, images, pageId } = setup();
    const notes = sheet.addElement(pageId, "textarea", { x: 0, y: 0 });
    const page = sheet.addElement(pageId, "image", { x: 0, y: 4 });
    sheet.setValue(notes?.id ?? "", "Map: !");
    images.insertImages([{ kind: "link", url: "https://example.com/map.png" }], { kind: "textarea", elementId: notes?.id ?? "", offset: 5 }, "sheet");

    expect(images.sourceKind).toBe("link");
    images.cancel();

    expect(sheet.values[notes?.id ?? ""]).toBe("Map: https://example.com/map.png!");
    expect(sheet.images).toEqual([]);

    images.insertImages([{ kind: "link", url: "https://example.com/map.png" }], { kind: "sheet", pageId, position: { x: 0, y: 8 } }, "sheet");
    images.cancel();
    expect(sheet.findElement(page?.id ?? "")).toMatchObject({ source: "" });
    expect(sheet.elements.filter((element) => element.type === "image")).toHaveLength(1);
  });

  it("links an image element to a new image from the empty dialog, with a file or a link", async () => {
    const { sheet, images, pageId, script } = setup();
    const elementId = sheet.addElement(pageId, "image", { x: 0, y: 0 })?.id ?? "";
    images.addForElement(elementId);

    expect(images.host).toBe("element");
    expect(images.isAdding).toBe(true);
    expect(images.key).toBe("");
    picker.next = imageFile("portrait.png");
    await images.pickFile();
    expect(images.key).toBe("portrait");
    images.save();

    expect(images.host).toBe(null);
    expect(sheet.findElement(elementId)).toMatchObject({ source: "#image.portrait", w: 10, h: 10 });
    expect(script.imageOf(elementId)).toEqual({ ok: true, value: { tab: "image", key: "portrait" } });

    images.addForElement(elementId);
    images.sourceKind = "link";
    images.setUrl("https://example.com/dragon.webp");
    images.save();
    expect(sheet.findElement(elementId)).toMatchObject({ source: "#image.dragon" });

    images.addForElement(elementId);
    images.cancel();
    images.startAdding();
    images.setUrl("https://example.com/wyvern.webp");
    images.sourceKind = "link";
    images.save();
    expect(sheet.findElement(elementId)).toMatchObject({ source: "#image.dragon" });
  });

  it("opens the dialog for a pasted link and places its element with the size of the loaded image", async () => {
    const { sheet, images, pageId } = setup();
    images.insertImages(
      [
        { kind: "link", url: "https://example.com/maps/Old%20Town.webp" },
        { kind: "file", file: imageFile("crest.png") },
      ],
      { kind: "sheet", pageId, position: { x: 1, y: 1 } },
      "sheet",
    );

    expect(images.host).toBe("sheet");
    expect(images.sourceKind).toBe("link");
    expect(images.key).toBe("old_town");
    images.recordSize({ kind: "link", url: "https://example.com/maps/Old%20Town.webp" }, { width: 192, height: 96 });
    images.save();
    await opened(images, "crest");
    images.save();

    expect(sheet.findImage("old_town")?.source).toEqual({ kind: "link", url: "https://example.com/maps/Old%20Town.webp" });
    expect(imageElements(sheet).map(({ source, x, w, h }) => ({ source, x, w, h }))).toEqual([
      { source: "#image.old_town", x: 1, w: 10, h: 5 },
      { source: "#image.crest", x: 11, w: 5, h: 3 },
    ]);
  });

  it("adds a link with a key from its file name and checks the address", () => {
    const { sheet, images } = setup();
    images.startAdding();
    images.sourceKind = "link";
    images.setUrl("http://example.com/dragon.webp");

    expect(images.key).toBe("dragon");
    expect(images.urlProblem).toBe("notHttps");
    expect(images.canSave).toBe(false);

    images.setUrl("https://example.com/dragon.webp");
    images.save();
    expect(sheet.images).toEqual([{ key: "dragon", source: { kind: "link", url: "https://example.com/dragon.webp" }, description: "" }]);
  });

  it("renames the references with the key and keeps its own order", async () => {
    const { sheet, images, script, pageId } = setup();
    await images.addFiles([imageFile("map.png"), imageFile("crest.png")]);
    const element = sheet.addElement(pageId, "image", { x: 0, y: 0 });
    sheet.updateElement(element?.id ?? "", { source: "true ? #image.map : #image.crest" });

    images.edit("map");
    images.key = "world_map";
    images.save();
    images.move("crest", 0);

    expect(sheet.findElement(element?.id ?? "")).toMatchObject({ source: "true ? #image.world_map : #image.crest" });
    expect(sheet.images.map((image) => image.key)).toEqual(["crest", "world_map"]);
    expect(script.usesOf("#image.world_map")).toMatchObject([{ elementId: element?.id, field: "source" }]);
  });

  it("asks before removing a used image", async () => {
    const { sheet, images, script, pageId } = setup();
    await images.addFiles([imageFile("map.png")]);
    const element = sheet.addElement(pageId, "image", { x: 0, y: 0 });
    sheet.updateElement(element?.id ?? "", { source: "#image.map" });

    images.edit("map");
    images.remove();
    expect(images.confirmingRemoval).toBe(true);
    images.confirmRemove();

    expect(sheet.images).toEqual([]);
    expect(script.errorsOf(element?.id ?? "")).toMatchObject([{ code: "unknownResource" }]);
  });
});
