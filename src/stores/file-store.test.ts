import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { dataUrlOf, fileIdOf } from "@/model/files";
import { useFileStore } from "@/stores/file-store";

const stored = vi.hoisted(() => new Map<string, { blob: Blob; usedAt: number }>());

vi.mock("@/persistence/stored-files", () => ({
  readStoredFile: (id: string) => Promise.resolve(stored.get(id)),
  writeStoredFile: (id: string, file: { blob: Blob; usedAt: number }) => Promise.resolve(void stored.set(id, file)),
  touchStoredFiles: (ids: readonly string[], usedAt: number) =>
    Promise.resolve(ids.forEach((id) => stored.has(id) && stored.set(id, { ...(stored.get(id) as { blob: Blob }), usedAt }))),
  staleStoredFileIds: (usedBefore: number) => Promise.resolve([...stored].filter(([, file]) => file.usedAt < usedBefore).map(([id]) => id)),
  deleteStoredFiles: (ids: readonly string[]) => Promise.resolve(ids.forEach((id) => stored.delete(id))),
}));

const png = (byte: number) => new Blob([new Uint8Array([byte])], { type: "image/png" });

describe("file store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    stored.clear();
  });

  it("stores a file once under its hash and serves it as an object URL", async () => {
    const files = useFileStore();
    const id = await files.add(png(1));
    expect(await files.add(png(1))).toBe(id);
    expect(stored.size).toBe(1);
    expect(files.stateOf(id)).toMatchObject({ status: "ready", type: "image/png" });
    expect(files.urlOf(id)).toMatch(/^blob:/);
  });

  it("loads stored files on demand and reports missing ones", async () => {
    const id = await fileIdOf(png(2));
    stored.set(id, { blob: png(2), usedAt: 0 });
    const files = useFileStore();
    expect(files.stateOf(id)).toEqual({ status: "loading" });
    expect(files.stateOf("f".repeat(64))).toEqual({ status: "loading" });
    await vi.waitFor(() => expect(files.stateOf(id).status).toBe("ready"));
    expect(files.stateOf("f".repeat(64))).toEqual({ status: "missing" });
  });

  it("imports embedded files whose id matches their content and exports them sorted", async () => {
    const files = useFileStore();
    const id = await fileIdOf(png(3));
    const url = await dataUrlOf(png(3));
    await files.importFiles({ [id]: url, ["0".repeat(64)]: url });
    expect([...stored.keys()]).toEqual([id]);
    expect(await files.exportFiles([id, id, "e".repeat(64)])).toEqual({ [id]: url });
  });

  it("cleans up old files nothing references, but keeps recent and new ones", async () => {
    const old = await fileIdOf(png(4));
    const kept = await fileIdOf(png(5));
    const recent = await fileIdOf(png(6));
    stored.set(old, { blob: png(4), usedAt: 0 });
    stored.set(kept, { blob: png(5), usedAt: 0 });
    stored.set(recent, { blob: png(6), usedAt: Date.now() });
    const files = useFileStore();
    const added = await files.add(png(7));
    stored.set(added, { blob: png(7), usedAt: 0 });
    await files.cleanUp(new Set([kept]));
    expect([...stored.keys()].toSorted()).toEqual([kept, recent, added].toSorted());
  });
});
