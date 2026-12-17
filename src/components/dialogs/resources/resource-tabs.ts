import type { Component } from "vue";

import ColorPreview from "@/components/dialogs/resources/ColorPreview.vue";
import FunctionPreview from "@/components/dialogs/resources/FunctionPreview.vue";
import IconPreview from "@/components/dialogs/resources/IconPreview.vue";
import ImagePreview from "@/components/dialogs/resources/ImagePreview.vue";
import StylePreview from "@/components/dialogs/resources/StylePreview.vue";
import TablePreview from "@/components/dialogs/resources/TablePreview.vue";
import type { ResourceTab } from "@/model/resources";

import IconGroup from "~icons/lucide/group";
import IconImage from "~icons/lucide/image";
import IconPaintbrush from "~icons/lucide/paintbrush";
import IconPalette from "~icons/lucide/palette";
import IconShapes from "~icons/lucide/shapes";
import IconSquareFunction from "~icons/lucide/square-function";
import IconTable from "~icons/lucide/table";
import IconVariable from "~icons/lucide/variable";

export interface ResourceTabInfo {
  icon: Component;
  preview?: Component;
}

export const resourceTabInfo: Record<ResourceTab, ResourceTabInfo> = {
  variables: { icon: IconVariable },
  functions: { icon: IconSquareFunction, preview: FunctionPreview },
  icons: { icon: IconShapes, preview: IconPreview },
  images: { icon: IconImage, preview: ImagePreview },
  colors: { icon: IconPalette, preview: ColorPreview },
  styles: { icon: IconPaintbrush, preview: StylePreview },
  tables: { icon: IconTable, preview: TablePreview },
  groups: { icon: IconGroup },
};
