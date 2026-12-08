import { resourceFiles, sheetResources, type ResourceKind } from "@/model/resources";
import type { Sheet } from "@/model/sheet";
import { colorValue, colorValueSchema, sheetColor, type ColorValue } from "@/model/sheet-colors";
import { iconContentSchema, type IconContent } from "@/model/sheet-icons";
import { imageContentSchema, type ImageContent } from "@/model/sheet-images";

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
  resourcesOf: (sheet) => Object.fromEntries(sheet.resources.icons.map((icon) => [icon.key, { file: icon.file }])),
  add: (sheet, key, content) => {
    sheet.resources.icons.push({ key, file: (content as IconContent).file });
  },
  filesOf: (content) => [(content as IconContent).file],
  renameReferences: (content) => content,
};

export const imageKind: ResourceKind = {
  tab: "images",
  referenceTab: "image",
  schema: imageContentSchema,
  resourcesOf: (sheet) => Object.fromEntries(sheet.resources.images.map(({ key, source, description }) => [key, { source, description }])),
  add: (sheet, key, content) => {
    const { source, description } = content as ImageContent;
    sheet.resources.images.push({ key, source, description });
  },
  renameReferences: (content) => content,
  filesOf: (content) => {
    const { source } = content as ImageContent;
    return source.kind === "file" ? [source.file] : [];
  },
};

export const RESOURCE_KINDS: readonly ResourceKind[] = [iconKind, imageKind, colorKind];

export function sheetFileIds(sheet: Sheet): string[] {
  return [...new Set(resourceFiles(sheetResources(sheet, RESOURCE_KINDS), RESOURCE_KINDS))];
}
