import { createStore, del, get, set, values } from "idb-keyval";

export interface BrowserSheet {
  id: string;
  name: string;
  text: string;
  usedAt: number;
}

export type BrowserSheetSummary = Omit<BrowserSheet, "text">;

const store = createStore("dynamic-sheets-browser", "sheets");

export async function listBrowserSheets(): Promise<BrowserSheetSummary[]> {
  const sheets = await values<BrowserSheet>(store);
  return sheets.map(({ id, name, usedAt }) => ({ id, name, usedAt }));
}

export async function readBrowserSheet(id: string) {
  return (await get<BrowserSheet>(id, store))?.text;
}

export function writeBrowserSheet(sheet: BrowserSheet) {
  return set(sheet.id, sheet, store);
}

export async function touchBrowserSheet(id: string, usedAt: number) {
  const sheet = await get<BrowserSheet>(id, store);
  if (sheet !== undefined) {
    await set(id, { ...sheet, usedAt }, store);
  }
}

export function deleteBrowserSheet(id: string) {
  return del(id, store);
}
