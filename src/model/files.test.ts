import { describe, expect, it } from "vitest";

import { blobOfDataUrl, dataUrlOf, fileIdOf, isFileId, sortedFiles } from "@/model/files";
import { SHOWCASE_FILES } from "@/model/showcase-sheet";

describe("files", () => {
  it("names a file by the SHA-256 hash of its bytes", async () => {
    const id = await fileIdOf(new Blob(["abc"]));
    expect(id).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(isFileId(id)).toBe(true);
    expect(isFileId(`${id}.png`)).toBe(false);
  });

  it("round-trips a file through a data URL with its type", async () => {
    const blob = new Blob([new Uint8Array([0, 1, 254, 255])], { type: "image/png" });
    const url = await dataUrlOf(blob);
    expect(url).toBe("data:image/png;base64,AAH+/w==");
    const decoded = blobOfDataUrl(url);
    expect(decoded?.type).toBe("image/png");
    expect(await fileIdOf(decoded ?? new Blob())).toBe(await fileIdOf(blob));
  });

  it("reads plain data URLs and rejects anything else", async () => {
    expect(await blobOfDataUrl("data:image/svg+xml,%3Csvg%3E")?.text()).toBe("<svg>");
    expect(blobOfDataUrl("https://example.com/a.png")).toBeUndefined();
    expect(blobOfDataUrl("data:image/png;base64,%%%")).toBeUndefined();
  });

  it("sorts embedded files by id, so equal sheets give equal text", () => {
    expect(Object.keys(sortedFiles({ b: "data:,", a: "data:," }))).toEqual(["a", "b"]);
  });

  it("names every showcase file by its hash", async () => {
    for (const [id, url] of Object.entries(SHOWCASE_FILES)) {
      expect(await fileIdOf(blobOfDataUrl(url) ?? new Blob())).toBe(id);
    }
  });
});
