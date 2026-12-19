import { SHEET_FILE_EXTENSION } from "@/model/sheet-file";

const SHEET_FILE_TYPES: FilePickerAcceptType[] = [{ description: "Dynamic Sheet", accept: { "application/json": [SHEET_FILE_EXTENSION] } }];
const UNSAFE_FILE_NAME_CHARACTERS = /[\\/:*?"<>|]+/g;

export function supportsFileSystemAccess() {
  return typeof window !== "undefined" && typeof window.showOpenFilePicker === "function" && typeof window.showSaveFilePicker === "function";
}

export function fileNameFor(sheetName: string, fallback: string) {
  const base = sheetName.replace(UNSAFE_FILE_NAME_CHARACTERS, " ").trim() || fallback;
  return `${base}${SHEET_FILE_EXTENSION}`;
}

export async function pickFileToOpen(): Promise<FileSystemFileHandle | undefined> {
  try {
    const [handle] = await window.showOpenFilePicker({ types: SHEET_FILE_TYPES });
    return handle;
  } catch (error) {
    return ignoreAbort(error);
  }
}

export async function pickFileToSave(suggestedName: string): Promise<FileSystemFileHandle | undefined> {
  try {
    return await window.showSaveFilePicker({ suggestedName, types: SHEET_FILE_TYPES });
  } catch (error) {
    return ignoreAbort(error);
  }
}

export async function hasFilePermission(handle: FileSystemFileHandle, ask: boolean) {
  const descriptor: FileSystemHandlePermissionDescriptor = { mode: "readwrite" };
  if ((await handle.queryPermission(descriptor)) === "granted") {
    return true;
  }
  return ask && (await handle.requestPermission(descriptor)) === "granted";
}

export async function readFileText(handle: FileSystemFileHandle) {
  const file = await handle.getFile();
  return { text: await file.text(), version: versionOf(file) };
}

export async function fileVersion(handle: FileSystemFileHandle) {
  return versionOf(await handle.getFile());
}

export async function writeFileText(handle: FileSystemFileHandle, text: string) {
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
  return fileVersion(handle);
}

export function isMissingFileError(error: unknown) {
  return error instanceof DOMException && error.name === "NotFoundError";
}

function versionOf(file: File) {
  return String(file.lastModified);
}

const FILE_INPUT_ACCEPT = {
  sheet: `${SHEET_FILE_EXTENSION},application/json`,
  svg: ".svg,image/svg+xml",
  image: ".png,.jpg,.jpeg,.webp,.gif,.avif,.svg,image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml",
  table: ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain",
} as const;

export type FileInputKind = keyof typeof FILE_INPUT_ACCEPT;

export function pickFileWithInput(kind: FileInputKind): Promise<File | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = FILE_INPUT_ACCEPT[kind];
    input.addEventListener("change", () => resolve(input.files?.[0]));
    input.addEventListener("cancel", () => resolve(undefined));
    input.click();
  });
}

export function downloadText(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}

function ignoreAbort(error: unknown): undefined {
  if (error instanceof DOMException && error.name === "AbortError") {
    return undefined;
  }
  throw error;
}
