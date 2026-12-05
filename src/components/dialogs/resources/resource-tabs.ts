import type { Component } from "vue";

import IconGroup from "~icons/lucide/group";
import IconImage from "~icons/lucide/image";
import IconPalette from "~icons/lucide/palette";
import IconShapes from "~icons/lucide/shapes";
import IconSquareFunction from "~icons/lucide/square-function";
import IconTable from "~icons/lucide/table";
import IconVariable from "~icons/lucide/variable";

export const RESOURCE_TABS = ["variables", "functions", "icons", "images", "colors", "tables", "groups"] as const;

export type ResourceTab = (typeof RESOURCE_TABS)[number];

export interface ResourceTabInfo {
  icon: Component;
  preview?: Component;
}

export const resourceTabInfo: Record<ResourceTab, ResourceTabInfo> = {
  variables: { icon: IconVariable },
  functions: { icon: IconSquareFunction },
  icons: { icon: IconShapes },
  images: { icon: IconImage },
  colors: { icon: IconPalette },
  tables: { icon: IconTable },
  groups: { icon: IconGroup },
};

export function isResourceTab(tab: string): tab is ResourceTab {
  return (RESOURCE_TABS as readonly string[]).includes(tab);
}
