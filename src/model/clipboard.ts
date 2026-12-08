import { z } from "zod";

import { elementSchema, type SheetElement } from "@/model/elements";
import { embeddedFilesSchema, type EmbeddedFiles } from "@/model/files";
import type { ResourceContents } from "@/model/resources";
import { CURRENT_SHEET_VERSION, valueSchema, type SheetValue } from "@/model/sheet";

export const ELEMENTS_FORMAT = "dynamic-sheet-elements";

export interface CopiedElements {
  elements: readonly SheetElement[];
  values: Readonly<Record<string, SheetValue>>;
  resources: ResourceContents;
  files: EmbeddedFiles;
}

const clipboardSchema = z.object({
  format: z.literal(ELEMENTS_FORMAT),
  version: z.literal(CURRENT_SHEET_VERSION),
  elements: z.array(elementSchema).min(1),
  values: z.record(z.string(), valueSchema).default({}),
  resources: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
  files: embeddedFilesSchema.default({}),
});

export function copiedElements(
  elements: readonly SheetElement[],
  values: Readonly<Record<string, SheetValue>>,
  resources: ResourceContents = {},
  files: EmbeddedFiles = {},
): CopiedElements {
  return {
    elements,
    resources,
    files,
    values: Object.fromEntries(
      elements.flatMap((element) => {
        const value = values[element.id];
        return value === undefined ? [] : [[element.id, value] as const];
      }),
    ),
  };
}

export function serializeElements({ elements, values, resources, files }: CopiedElements) {
  return JSON.stringify({ format: ELEMENTS_FORMAT, version: CURRENT_SHEET_VERSION, elements, values, resources, files }, null, 2);
}

export function parseElements(text: string): CopiedElements | undefined {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return undefined;
  }
  const parsed = clipboardSchema.safeParse(data);
  return parsed.success ? copiedElements(parsed.data.elements, parsed.data.values, parsed.data.resources, parsed.data.files) : undefined;
}
