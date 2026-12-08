import { createStore, delMany, get, getMany, keys, set, setMany } from "idb-keyval";

export interface StoredFile {
  blob: Blob;
  usedAt: number;
}

const store = createStore("dynamic-sheets-files", "files");

export function readStoredFile(id: string) {
  return get<StoredFile>(id, store);
}

export function writeStoredFile(id: string, file: StoredFile) {
  return set(id, file, store);
}

export async function touchStoredFiles(ids: readonly string[], usedAt: number) {
  const files = await getMany<StoredFile | undefined>([...ids], store);
  const touched = ids.flatMap((id, index) => {
    const file = files[index];
    return file === undefined ? [] : [[id, { ...file, usedAt }] as [string, StoredFile]];
  });
  await setMany(touched, store);
}

export async function staleStoredFileIds(usedBefore: number) {
  const ids = (await keys(store)).map(String);
  const files = await getMany<StoredFile | undefined>(ids, store);
  return ids.filter((_, index) => (files[index]?.usedAt ?? 0) < usedBefore);
}

export function deleteStoredFiles(ids: readonly string[]) {
  return delMany([...ids], store);
}
