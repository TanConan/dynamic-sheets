import { resourceFiles, sheetResources, type ResourceKind } from "@/model/resources";
import type { Sheet } from "@/model/sheet";
import { colorValue, colorValueSchema, sheetColor, type ColorValue } from "@/model/sheet-colors";
import { functionContentOf, functionContentSchema, functionReferences, renameFunctionReferences, type FunctionContent } from "@/model/sheet-functions";
import { iconContentSchema, type IconContent } from "@/model/sheet-icons";
import { imageContentSchema, type ImageContent } from "@/model/sheet-images";
import { renameStyleReferences, styleContentSchema, styleReferences, type StyleContent } from "@/model/sheet-styles";
import { referencedResourceKeys, renameCellReferences, tableContentSchema, type TableContent } from "@/model/sheet-tables";
import { STYLE_TAB, TABLE_TAB } from "@/script";
import { FUNCTION_TAB } from "@/script/function-references";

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

const CELL_KINDS = [iconKind, imageKind, colorKind];

export const tableKind: ResourceKind = {
  tab: "tables",
  referenceTab: TABLE_TAB,
  schema: tableContentSchema,
  resourcesOf: (sheet) => Object.fromEntries(sheet.resources.tables.map(({ key, matching, columns, rows }) => [key, { matching, columns, rows }])),
  add: (sheet, key, content) => {
    const { matching, columns, rows } = content as TableContent;
    sheet.resources.tables.push({ key, matching, columns, rows });
  },
  renameReferences: (content, renames) =>
    CELL_KINDS.reduce((table, kind) => {
      const names = renames.get(kind.tab);
      return names === undefined ? table : renameCellReferences(table, kind.referenceTab, names);
    }, content as TableContent),
  referencesOf: (content) => referencedResourceKeys(content as TableContent).map(({ tab, key }) => ({ referenceTab: tab, key })),
};

export const functionKind: ResourceKind = {
  tab: "functions",
  referenceTab: FUNCTION_TAB,
  schema: functionContentSchema,
  resourcesOf: (sheet) => Object.fromEntries(sheet.resources.functions.map((sheetFunction) => [sheetFunction.name, functionContentOf(sheetFunction)])),
  add: (sheet, key, content) => {
    const { description, params, body } = content as FunctionContent;
    sheet.resources.functions.push({ name: key, description, params: params.map((param) => ({ ...param })), body });
  },
  renameReferences: (content, renames) => renameFunctionReferences(content as FunctionContent, renames),
  referencesOf: (content) => functionReferences(content as FunctionContent),
};

export const styleKind: ResourceKind = {
  tab: "styles",
  referenceTab: STYLE_TAB,
  schema: styleContentSchema,
  resourcesOf: (sheet) => Object.fromEntries(sheet.resources.styles.map(({ key, style }) => [key, { style }])),
  add: (sheet, key, content) => {
    sheet.resources.styles.push({ key, style: (content as StyleContent).style });
  },
  renameReferences: (content, renames) => renameStyleReferences(content as StyleContent, renames),
  referencesOf: (content) => styleReferences(content as StyleContent),
};

export const RESOURCE_KINDS: readonly ResourceKind[] = [...CELL_KINDS, tableKind, styleKind, functionKind];

export function sheetFileIds(sheet: Sheet): string[] {
  return [...new Set(resourceFiles(sheetResources(sheet, RESOURCE_KINDS), RESOURCE_KINDS))];
}
