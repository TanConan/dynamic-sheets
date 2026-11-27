import type { Component } from "vue";

import type { ElementType } from "@/model/elements";
import IconAlignLeft from "~icons/lucide/align-left";
import IconCircleDot from "~icons/lucide/circle-dot";
import IconHash from "~icons/lucide/hash";
import IconSquareCheck from "~icons/lucide/square-check";
import IconSquareChevronDown from "~icons/lucide/square-chevron-down";
import IconTag from "~icons/lucide/tag";
import IconType from "~icons/lucide/type";

export const elementIcons: Record<ElementType, Component> = {
  text: IconType,
  label: IconTag,
  textarea: IconAlignLeft,
  number: IconHash,
  checkbox: IconSquareCheck,
  select: IconSquareChevronDown,
  "radio-group": IconCircleDot,
};
