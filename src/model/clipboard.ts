import { z } from "zod";

import { elementSchema, type SheetElement } from "@/model/elements";
import { CURRENT_SHEET_VERSION, valueSchema, type SheetValue } from "@/model/sheet";

export const ELEMENTS_FORMAT = "dynamic-sheet-elements";

export interface CopiedElements {
  elements: readonly SheetElement[];
  values: Readonly<Record<string, SheetValue>>;
}

const clipboardSchema = z.object({
  format: z.literal(ELEMENTS_FORMAT),
  version: z.literal(CURRENT_SHEET_VERSION),
  elements: z.array(elementSchema).min(1),
  values: z.record(z.string(), valueSchema).default({}),
});

export function copiedElements(elements: readonly SheetElement[], values: Readonly<Record<string, SheetValue>>): CopiedElements {
  return {
    elements,
    values: Object.fromEntries(
      elements.flatMap((element) => {
        const value = values[element.id];
        return value === undefined ? [] : [[element.id, value] as const];
      }),
    ),
  };
}

export function serializeElements({ elements, values }: CopiedElements) {
  return JSON.stringify({ format: ELEMENTS_FORMAT, version: CURRENT_SHEET_VERSION, elements, values }, null, 2);
}

export function parseElements(text: string): CopiedElements | undefined {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return undefined;
  }
  const parsed = clipboardSchema.safeParse(data);
  return parsed.success ? copiedElements(parsed.data.elements, parsed.data.values) : undefined;
}
