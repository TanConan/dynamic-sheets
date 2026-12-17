import type { Component } from "vue";

import type { ElementType, NewElement } from "@/model/elements";
import type { Display, DisplayKind } from "@/script";
import IconAlignLeft from "~icons/lucide/align-left";
import IconBatteryMedium from "~icons/lucide/battery-medium";
import IconCircle from "~icons/lucide/circle";
import IconCircleCheck from "~icons/lucide/circle-check";
import IconCircleDot from "~icons/lucide/circle-dot";
import IconHash from "~icons/lucide/hash";
import IconImage from "~icons/lucide/image";
import IconListChecks from "~icons/lucide/list-checks";
import IconMousePointerClick from "~icons/lucide/mouse-pointer-click";
import IconSlash from "~icons/lucide/slash";
import IconSquare from "~icons/lucide/square";
import IconSquareCheck from "~icons/lucide/square-check";
import IconSquareChevronDown from "~icons/lucide/square-chevron-down";
import IconSquareSplitHorizontal from "~icons/lucide/square-split-horizontal";
import IconSquareSquare from "~icons/lucide/square-square";
import IconTag from "~icons/lucide/tag";
import IconType from "~icons/lucide/type";

export const elementIcons: Record<ElementType, Component> = {
  text: IconType,
  label: IconTag,
  textarea: IconAlignLeft,
  number: IconHash,
  checkbox: IconSquareCheck,
  choice: IconListChecks,
  image: IconImage,
  button: IconMousePointerClick,
  shape: IconSquare,
};

export const displayIcons: { [Kind in DisplayKind]: Record<Display<Kind>, Component> } = {
  checkbox: { "square-checkmark": IconSquareCheck, square: IconSquareSquare, "circle-checkmark": IconCircleCheck, circle: IconCircleDot },
  choice: { dropdown: IconSquareChevronDown, radio: IconCircleDot, segment: IconSquareSplitHorizontal },
  number: { dropdown: IconSquareChevronDown, progress: IconBatteryMedium },
  shape: { rectangle: IconSquare, ellipse: IconCircle, line: IconSlash },
};

export function newElementIcon({ type, display }: NewElement): Component {
  return type === "shape" && display !== undefined ? displayIcons.shape[display] : elementIcons[type];
}
