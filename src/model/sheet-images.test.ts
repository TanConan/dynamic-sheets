import { describe, expect, it } from "vitest";

import {
  elementSizeOfImage,
  fittedSize,
  imageHost,
  imageKeyFromName,
  imageKeyFromUrl,
  imageKeyProblem,
  imageLinkIn,
  imageUrlProblem,
  insertSourcesOf,
  sheetImageSchema,
  type SheetImage,
} from "@/model/sheet-images";

const portrait: SheetImage = { key: "portrait", source: { kind: "link", url: "https://example.com/portrait.png" }, description: "" };

describe("image keys", () => {
  it("suggests a key from a file name, unique among the images", () => {
    expect(imageKeyFromName("Hero Portrait.PNG", [])).toBe("hero_portrait");
    expect(imageKeyFromName("map.jpeg", ["map"])).toBe("map_2");
    expect(imageKeyFromName("2024-map.webp", [])).toBe("image_2024_map");
    expect(imageKeyFromName("", [])).toBe("");
    expect(imageKeyFromName("!!!.png", [])).toBe("");
  });

  it("suggests a key from the file name of a link", () => {
    expect(imageKeyFromUrl("https://example.com/images/Dragon%20Map.png?size=2", [])).toBe("dragon_map");
    expect(imageKeyFromUrl("https://example.com/", [])).toBe("");
    expect(imageKeyFromUrl("not a url", [])).toBe("");
  });

  it("checks a key like the other resources", () => {
    expect(imageKeyProblem([portrait], "")).toBe("required");
    expect(imageKeyProblem([portrait], "1st")).toBe("invalid");
    expect(imageKeyProblem([portrait], "portrait")).toBe("taken");
    expect(imageKeyProblem([portrait], "portrait", "portrait")).toBeUndefined();
    expect(imageKeyProblem([portrait], "map")).toBeUndefined();
  });
});

describe("image links", () => {
  it("only accepts https addresses", () => {
    expect(imageUrlProblem("")).toBe("required");
    expect(imageUrlProblem("example.com/a.png")).toBe("invalid");
    expect(imageUrlProblem("http://example.com/a.png")).toBe("notHttps");
    expect(imageUrlProblem("https://example.com/a.png")).toBeUndefined();
    expect(sheetImageSchema.safeParse({ ...portrait, source: { kind: "link", url: "http://example.com/a.png" } }).success).toBe(false);
  });

  it("recognizes a pasted text as an image link only when it is one https address of an image file", () => {
    expect(imageLinkIn("  https://example.com/maps/Dragon.PNG?size=2\n")).toBe("https://example.com/maps/Dragon.PNG?size=2");
    expect(imageLinkIn("https://example.com/a.svg#icon")).toBe("https://example.com/a.svg#icon");
    expect(imageLinkIn("https://example.com/page.html")).toBeUndefined();
    expect(imageLinkIn("https://example.com/")).toBeUndefined();
    expect(imageLinkIn("https://example.com/?file=a.png")).toBeUndefined();
    expect(imageLinkIn("http://example.com/a.png")).toBeUndefined();
    expect(imageLinkIn("see https://example.com/a.png")).toBeUndefined();
    expect(imageLinkIn("dragon.png")).toBeUndefined();
  });

  it("takes pasted or dropped files first, then an image link", () => {
    const data = (files: File[], text: Record<string, string>) => ({ files: files as unknown as FileList, getData: (type: string) => text[type] ?? "" });
    const file = new File(["x"], "a.png", { type: "image/png" });
    expect(insertSourcesOf(data([file], { "text/plain": "https://example.com/b.png" }))).toEqual([{ kind: "file", file }]);
    expect(insertSourcesOf(data([], { "text/uri-list": "https://example.com/b.png", "text/plain": "B" }))).toEqual([
      { kind: "link", url: "https://example.com/b.png" },
    ]);
    expect(insertSourcesOf(data([], { "text/plain": "https://example.com/b.png" }))).toEqual([{ kind: "link", url: "https://example.com/b.png" }]);
    expect(insertSourcesOf(data([], { "text/plain": "Some notes" }))).toEqual([]);
    expect(insertSourcesOf(null)).toEqual([]);
  });

  it("shows the host of a link", () => {
    expect(imageHost("https://images.example.com/a.png")).toBe("images.example.com");
  });
});

describe("image sizes", () => {
  it("gives an element the natural size of its image in cells, scaled down to fit", () => {
    expect(elementSizeOfImage({ width: 96, height: 48 }, 5, { w: 40, h: 50 })).toEqual({ w: 5, h: 3 });
    expect(elementSizeOfImage({ width: 1920, height: 960 }, 5, { w: 40, h: 50 })).toEqual({ w: 40, h: 20 });
    expect(elementSizeOfImage({ width: 1, height: 1 }, 5, { w: 40, h: 50 })).toEqual({ w: 1, h: 1 });
  });

  it("scales the longer edge down to a maximum", () => {
    expect(fittedSize(4096, 1024, 2048)).toEqual({ width: 2048, height: 512 });
    expect(fittedSize(800, 600, 2048)).toEqual({ width: 800, height: 600 });
  });
});
