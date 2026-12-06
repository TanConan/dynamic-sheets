import type { ResourceKind } from "@/model/resources";
import { colorValue, colorValueSchema, sheetColor, type ColorValue } from "@/model/sheet-colors";

export const colorKind: ResourceKind = {
  tab: "colors",
  referenceTab: "color",
  schema: colorValueSchema,
  resourcesOf: (sheet) => Object.fromEntries(sheet.resources.colors.map((color) => [color.key, colorValue(color)])),
  add: (sheet, key, content) => {
    sheet.resources.colors.push(sheetColor(key, content as ColorValue));
  },
  renameReferences: (content) => content,
};

export const RESOURCE_KINDS: readonly ResourceKind[] = [colorKind];
