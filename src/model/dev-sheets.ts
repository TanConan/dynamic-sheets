import { createDemoSheet } from "@/model/demo-sheet";
import type { EmbeddedFiles } from "@/model/files";
import type { Sheet } from "@/model/sheet";
import { createShowcaseSheet, SHOWCASE_FILES } from "@/model/showcase-sheet";

export interface DevSheet {
  sheet: Sheet;
  files: EmbeddedFiles;
}

const devSheets = {
  demo: () => ({ sheet: createDemoSheet(), files: {} }),
  showcase: () => ({ sheet: createShowcaseSheet(), files: SHOWCASE_FILES }),
} as const satisfies Record<string, () => DevSheet>;

export function devSheetFor(search: string): DevSheet | undefined {
  const params = new URLSearchParams(search);
  const key = (Object.keys(devSheets) as (keyof typeof devSheets)[]).find((name) => params.has(name));
  return key === undefined ? undefined : devSheets[key]();
}
