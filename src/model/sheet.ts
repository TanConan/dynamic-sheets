import { z } from "zod";

import { elementSchema, type SheetElement } from "@/model/elements";

export const SHEET_FORMAT = "dynamic-sheet";
export const CURRENT_SHEET_VERSION = 1;

const hexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);

export const paletteColorSchema = z.object({
  light: hexColorSchema,
  dark: hexColorSchema.optional(),
});

export const paletteSchema = z.object({
  primary: paletteColorSchema,
  accent: paletteColorSchema,
  paper: paletteColorSchema,
  ink: paletteColorSchema,
  border: paletteColorSchema,
});

export const pageSizeSchema = z.object({
  width: z.number().positive(),
  height: z.number().positive(),
});

export const gridSchema = z.object({
  cellSize: z.number().positive(),
});

export const pageSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  showName: z.boolean(),
  elements: z.array(elementSchema),
});

export const valueSchema = z.union([z.number(), z.string(), z.boolean()]);

export const sheetSchema = z
  .object({
    format: z.literal(SHEET_FORMAT),
    version: z.literal(CURRENT_SHEET_VERSION),
    name: z.string(),
    layout: z.object({
      page: pageSizeSchema,
      grid: gridSchema,
      palette: paletteSchema,
      pages: z.array(pageSchema).min(1),
    }),
    values: z.record(z.string(), valueSchema),
  })
  .superRefine((sheet, context) => {
    const ids = new Set<string>();
    const items = sheet.layout.pages.flatMap((page) => [page.id, ...page.elements.flatMap(elementIds)]);
    for (const id of items) {
      if (ids.has(id)) {
        context.addIssue({ code: "custom", message: `Duplicate id "${id}"`, path: ["layout", "pages"] });
      }
      ids.add(id);
    }
  });

export type PaletteColor = z.infer<typeof paletteColorSchema>;
export type Palette = z.infer<typeof paletteSchema>;
export type PaletteRole = keyof Palette;
export type PageSize = z.infer<typeof pageSizeSchema>;
export type Grid = z.infer<typeof gridSchema>;
export type Page = z.infer<typeof pageSchema>;
export type SheetValue = z.infer<typeof valueSchema>;
export type Sheet = z.infer<typeof sheetSchema>;

export const pageSizePresets = {
  a4: { width: 210, height: 297 },
  a5: { width: 148, height: 210 },
  letter: { width: 215.9, height: 279.4 },
} as const satisfies Record<string, PageSize>;

export type PageSizePreset = keyof typeof pageSizePresets;

export function matchPageSizePreset(size: PageSize): PageSizePreset | undefined {
  return (Object.keys(pageSizePresets) as PageSizePreset[]).find((preset) => {
    const candidate = pageSizePresets[preset];
    return candidate.width === size.width && candidate.height === size.height;
  });
}

export type PageOrientation = "portrait" | "landscape";

export function pageOrientation(size: PageSize): PageOrientation {
  return size.width > size.height ? "landscape" : "portrait";
}

export function orientPageSize(size: PageSize, orientation: PageOrientation): PageSize {
  return pageOrientation(size) === orientation ? { ...size } : { width: size.height, height: size.width };
}

export function matchOrientedPageSizePreset(size: PageSize): PageSizePreset | undefined {
  return matchPageSizePreset(orientPageSize(size, "portrait"));
}

export function defaultPalette(): Palette {
  return {
    primary: { light: "#4f46e5" },
    accent: { light: "#db2777" },
    paper: { light: "#ffffff" },
    ink: { light: "#1e293b" },
    border: { light: "#cbd5e1" },
  };
}

export function createPage(name: string): Page {
  return { id: crypto.randomUUID(), name, showName: true, elements: [] };
}

export function createSheet(firstPageName: string): Sheet {
  return {
    format: SHEET_FORMAT,
    version: CURRENT_SHEET_VERSION,
    name: "",
    layout: {
      page: { ...pageSizePresets.a4 },
      grid: { cellSize: 5 },
      palette: defaultPalette(),
      pages: [createPage(firstPageName)],
    },
    values: {},
  };
}

function elementIds(element: SheetElement) {
  return [element.id, ...("options" in element ? element.options.map((option) => option.id) : [])];
}
