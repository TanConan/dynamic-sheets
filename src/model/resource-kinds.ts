import type { ResourceKind } from "@/model/resources";
import { colorValue, colorValueSchema, sheetColor, type ColorValue } from "@/model/sheet-colors";
import { iconContentSchema, type IconContent } from "@/model/sheet-icons";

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

export const iconKind: ResourceKind = {
  tab: "icons",
  referenceTab: "icon",
  schema: iconContentSchema,
  resourcesOf: (sheet) => Object.fromEntries(sheet.resources.icons.map((icon) => [icon.key, { svg: icon.svg }])),
  add: (sheet, key, content) => {
    sheet.resources.icons.push({ key, svg: (content as IconContent).svg });
  },
  renameReferences: (content) => content,
};

export const RESOURCE_KINDS: readonly ResourceKind[] = [iconKind, colorKind];
