import { z } from "zod";

const FILE_ID = /^[0-9a-f]{64}$/;
const DATA_URL = /^data:([^;,]*)(;base64)?,(.*)$/s;

export const fileIdSchema = z.string().regex(FILE_ID);

export const embeddedFilesSchema = z.record(fileIdSchema, z.string().regex(DATA_URL));

export type EmbeddedFiles = z.infer<typeof embeddedFilesSchema>;

export function isFileId(id: string) {
  return FILE_ID.test(id);
}

export async function fileIdOf(blob: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function dataUrlOf(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return `data:${blob.type};base64,${btoa(binary)}`;
}

export function blobOfDataUrl(url: string): Blob | undefined {
  const match = DATA_URL.exec(url);
  if (match === null) {
    return undefined;
  }
  const [, type = "", base64, payload = ""] = match;
  try {
    if (base64 === undefined) {
      return new Blob([decodeURIComponent(payload)], { type });
    }
    const binary = atob(payload);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new Blob([bytes], { type });
  } catch {
    return undefined;
  }
}

export function sortedFiles(files: Readonly<Record<string, string>>): EmbeddedFiles {
  return Object.fromEntries(Object.entries(files).toSorted(([a], [b]) => a.localeCompare(b)));
}
