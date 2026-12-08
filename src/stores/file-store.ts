import { defineStore } from "pinia";
import { shallowReactive } from "vue";

import { blobOfDataUrl, dataUrlOf, fileIdOf, sortedFiles, type EmbeddedFiles } from "@/model/files";
import { deleteStoredFiles, readStoredFile, staleStoredFileIds, touchStoredFiles, writeStoredFile } from "@/persistence/stored-files";

export const FILE_RETENTION = 24 * 60 * 60 * 1000;

export type FileState = { status: "loading" } | { status: "missing" } | { status: "ready"; url: string; type: string; size: number };

const LOADING: FileState = { status: "loading" };
const MISSING: FileState = { status: "missing" };

export const useFileStore = defineStore("files", () => {
  const states = shallowReactive(new Map<string, FileState>());
  const blobs = new Map<string, Blob>();
  const requested = new Set<string>();
  const addedInSession = new Set<string>();

  function stateOf(id: string): FileState {
    const state = states.get(id);
    if (state === undefined && !requested.has(id)) {
      requested.add(id);
      queueMicrotask(() => void load(id));
    }
    return state ?? LOADING;
  }

  function urlOf(id: string) {
    const state = stateOf(id);
    return state.status === "ready" ? state.url : undefined;
  }

  async function load(id: string) {
    const stored = await readStoredFile(id).catch(() => undefined);
    if (stored === undefined) {
      if (!blobs.has(id)) {
        states.set(id, MISSING);
      }
      return;
    }
    show(id, stored.blob);
  }

  function show(id: string, blob: Blob) {
    if (blobs.has(id)) {
      return;
    }
    blobs.set(id, blob);
    requested.add(id);
    states.set(id, { status: "ready", url: URL.createObjectURL(blob), type: blob.type, size: blob.size });
  }

  async function add(blob: Blob) {
    const id = await fileIdOf(blob);
    addedInSession.add(id);
    show(id, blob);
    await writeStoredFile(id, { blob, usedAt: Date.now() });
    return id;
  }

  async function importFiles(files: EmbeddedFiles) {
    for (const [id, url] of Object.entries(files)) {
      const blob = blobOfDataUrl(url);
      if (blob !== undefined && (await fileIdOf(blob)) === id) {
        await add(blob);
      }
    }
  }

  async function blobOf(id: string) {
    return blobs.get(id) ?? (await readStoredFile(id).catch(() => undefined))?.blob;
  }

  async function exportFiles(ids: Iterable<string>): Promise<EmbeddedFiles> {
    const entries = await Promise.all(
      [...new Set(ids)].map(async (id) => {
        const blob = await blobOf(id);
        return blob === undefined ? [] : [[id, await dataUrlOf(blob)] as const];
      }),
    );
    return sortedFiles(Object.fromEntries(entries.flat()));
  }

  async function touch(ids: Iterable<string>) {
    await touchStoredFiles([...new Set(ids)], Date.now()).catch(() => undefined);
  }

  async function cleanUp(referenced: ReadonlySet<string>) {
    const stale = await staleStoredFileIds(Date.now() - FILE_RETENTION);
    await deleteStoredFiles(stale.filter((id) => !referenced.has(id) && !addedInSession.has(id)));
  }

  return { stateOf, urlOf, add, importFiles, blobOf, exportFiles, touch, cleanUp };
});
