import { createStore, del, get, set } from "idb-keyval";
import { z } from "zod";

import { sheetLocationSchema } from "@/persistence/locations";

const store = createStore("dynamic-sheets-state", "state");
const DRAFT_KEY = "draft";
const HANDLE_PREFIX = "file-handle:";

const draftSchema = z.object({
  text: z.string(),
  location: sheetLocationSchema.nullable(),
  version: z.string().optional(),
});

export type Draft = z.infer<typeof draftSchema>;

export async function readDraft(): Promise<Draft | undefined> {
  const parsed = draftSchema.safeParse(await get(DRAFT_KEY, store));
  return parsed.success ? parsed.data : undefined;
}

export function writeDraft(draft: Draft) {
  return set(DRAFT_KEY, draft, store);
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
