import { createStore, del, get, set } from "idb-keyval";

const store = createStore("dynamic-sheets-state", "state");
const DRAFT_KEY = "draft";
const HANDLE_PREFIX = "file-handle:";

export function readDraft() {
  return get<string>(DRAFT_KEY, store);
}

export function writeDraft(text: string) {
  return set(DRAFT_KEY, text, store);
}

export function clearDraft() {
  return del(DRAFT_KEY, store);
}

export function readFileHandle(id: string) {
  return get<FileSystemFileHandle>(HANDLE_PREFIX + id, store);
}

export function writeFileHandle(id: string, handle: FileSystemFileHandle) {
  return set(HANDLE_PREFIX + id, handle, store);
}

export function deleteFileHandle(id: string) {
  return del(HANDLE_PREFIX + id, store);
}
