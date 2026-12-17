import { z } from "zod";

import { isBuiltInIconKey } from "@/model/built-in-icons";
import { elementSchema, type SheetElement } from "@/model/elements";
import { defaultColors, sheetColorSchema, THEME_COLOR_KEYS } from "@/model/sheet-colors";
import { sheetFunctionSchema } from "@/model/sheet-functions";
import { groupProblems, sheetGroupSchema } from "@/model/sheet-groups";
import { sheetIconSchema } from "@/model/sheet-icons";
import { sheetImageSchema } from "@/model/sheet-images";
import { sheetStyleSchema } from "@/model/sheet-styles";
import { sheetTableSchema } from "@/model/sheet-tables";

export const SHEET_FORMAT = "dynamic-sheet";
export const CURRENT_SHEET_VERSION = 1;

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

function duplicates(values: readonly string[]) {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

export const sheetSchema = z
  .object({
    format: z.literal(SHEET_FORMAT),
    version: z.literal(CURRENT_SHEET_VERSION),
    name: z.string(),
    layout: z.object({
      page: pageSizeSchema,
      grid: gridSchema,
      pages: z.array(pageSchema).min(1),
    }),
    resources: z.object({
      colors: z.array(sheetColorSchema),
      icons: z.array(sheetIconSchema).default([]),
      images: z.array(sheetImageSchema).default([]),
      tables: z.array(sheetTableSchema).default([]),
      styles: z.array(sheetStyleSchema).default([]),
      groups: z.array(sheetGroupSchema).default([]),
      functions: z.array(sheetFunctionSchema).default([]),
    }),
    values: z.record(z.string(), valueSchema),
  })
  .superRefine((sheet, context) => {
    const ids = [...sheet.layout.pages.flatMap((page) => [page.id, ...page.elements.flatMap(elementIds)]), ...sheet.resources.groups.map((group) => group.id)];
    for (const id of duplicates(ids)) {
      context.addIssue({ code: "custom", message: `Duplicate id "${id}"`, path: ["layout", "pages"] });
    }
    const colorKeys = sheet.resources.colors.map((color) => color.key);
    for (const key of duplicates(colorKeys)) {
      context.addIssue({ code: "custom", message: `Duplicate color "${key}"`, path: ["resources", "colors"] });
    }
    for (const key of THEME_COLOR_KEYS.filter((themeKey) => !colorKeys.includes(themeKey))) {
      context.addIssue({ code: "custom", message: `Missing theme color "${key}"`, path: ["resources", "colors"] });
    }
    const iconKeys = sheet.resources.icons.map((icon) => icon.key);
    for (const key of duplicates(iconKeys)) {
      context.addIssue({ code: "custom", message: `Duplicate icon "${key}"`, path: ["resources", "icons"] });
    }
    for (const key of iconKeys.filter(isBuiltInIconKey)) {
      context.addIssue({ code: "custom", message: `Icon "${key}" is built in`, path: ["resources", "icons"] });
    }
    for (const key of duplicates(sheet.resources.images.map((image) => image.key))) {
      context.addIssue({ code: "custom", message: `Duplicate image "${key}"`, path: ["resources", "images"] });
    }
    for (const key of duplicates(sheet.resources.tables.map((table) => table.key))) {
      context.addIssue({ code: "custom", message: `Duplicate table "${key}"`, path: ["resources", "tables"] });
    }
    for (const key of duplicates(sheet.resources.styles.map((style) => style.key))) {
      context.addIssue({ code: "custom", message: `Duplicate style "${key}"`, path: ["resources", "styles"] });
    }
    for (const key of duplicates(sheet.resources.groups.map((group) => group.key))) {
      context.addIssue({ code: "custom", message: `Duplicate group "${key}"`, path: ["resources", "groups"] });
    }
    for (const name of duplicates(sheet.resources.functions.map((sheetFunction) => sheetFunction.name))) {
      context.addIssue({ code: "custom", message: `Duplicate function "${name}"`, path: ["resources", "functions"] });
    }
    for (const message of groupProblems(sheet)) {
      context.addIssue({ code: "custom", message, path: ["layout", "pages"] });
    }
  });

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
      pages: [createPage(firstPageName)],
    },
    resources: { colors: defaultColors(), icons: [], images: [], tables: [], styles: [], groups: [], functions: [] },
    values: {},
  };
}

function elementIds(element: SheetElement) {
  return [element.id, ...("options" in element ? element.options.map((option) => option.id) : [])];
}
