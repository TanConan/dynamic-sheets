import { createDemoSheet } from "@/model/demo-sheet";
import type { Sheet } from "@/model/sheet";
import { createShowcaseSheet } from "@/model/showcase-sheet";

const devSheets = {
  demo: createDemoSheet,
  showcase: createShowcaseSheet,
} as const satisfies Record<string, () => Sheet>;

export function devSheetFor(search: string): Sheet | undefined {
  const params = new URLSearchParams(search);
  const key = (Object.keys(devSheets) as (keyof typeof devSheets)[]).find((name) => params.has(name));
  return key === undefined ? undefined : devSheets[key]();
}
