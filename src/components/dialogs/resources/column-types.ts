import type { Component } from "vue";

import type { ColumnType } from "@/script";
import IconHash from "~icons/lucide/hash";
import IconBraces from "~icons/lucide/braces";
import IconImage from "~icons/lucide/image";
import IconPalette from "~icons/lucide/palette";
import IconShapes from "~icons/lucide/shapes";
import IconSquareCheck from "~icons/lucide/square-check";
import IconType from "~icons/lucide/type";

export const columnTypeIcons: Record<ColumnType, Component> = {
  number: IconHash,
  text: IconType,
  template: IconBraces,
  boolean: IconSquareCheck,
  color: IconPalette,
  icon: IconShapes,
  image: IconImage,
};
