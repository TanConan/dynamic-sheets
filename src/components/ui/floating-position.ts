import { nextTick } from "vue";

export interface FloatingAnchor {
  left: number;
  top: number;
  bottom: number;
  width?: number;
}

export interface FloatingPosition {
  left: number;
  top: number;
  maxWidth: number;
  maxHeight: number;
}

export type FloatingSide = "below" | "above";

const GAP = 4;
const VIEWPORT_MARGIN = 8;
const CLIPPING_OVERFLOW = /auto|scroll|hidden|clip/;

export interface FloatingArea {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export async function anchorAfterRender(rect: () => DOMRect): Promise<FloatingAnchor> {
  await nextTick();
  const { left, top, bottom, width } = rect();
  return { left, top, bottom, width };
}

export function floatingPosition(element: HTMLElement, anchor: FloatingAnchor, preferred: FloatingSide): FloatingPosition | undefined {
  const origin = element.getBoundingClientRect();
  const zoom = Number.parseFloat(getComputedStyle(element).getPropertyValue("--sheet-zoom")) || 1;
  const placed = placeInArea(
    { width: element.offsetWidth, height: element.offsetHeight },
    anchor,
    visibleArea(element.offsetParent ?? element.parentElement),
    preferred,
  );
  return placed === undefined ? undefined : { ...placed, left: (placed.left - origin.left) / zoom, top: (placed.top - origin.top) / zoom };
}

export function viewportArea(): FloatingArea {
  return { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
}

export function placeInArea(
  size: { width: number; height: number },
  anchor: FloatingAnchor,
  area: FloatingArea,
  preferred: FloatingSide,
): FloatingPosition | undefined {
  if (anchor.bottom <= area.top || anchor.top >= area.bottom) {
    return undefined;
  }
  const space = {
    below: area.bottom - anchor.bottom - GAP - VIEWPORT_MARGIN,
    above: anchor.top - area.top - GAP - VIEWPORT_MARGIN,
  };
  const other: FloatingSide = preferred === "below" ? "above" : "below";
  const side = size.height <= space[preferred] || (size.height > space[other] && space[preferred] >= space[other]) ? preferred : other;
  const maxHeight = Math.min(size.height, space[side]);
  const maxWidth = Math.min(size.width, area.right - area.left - 2 * VIEWPORT_MARGIN);
  const left = Math.max(area.left + VIEWPORT_MARGIN, Math.min(anchor.left, area.right - maxWidth - VIEWPORT_MARGIN));
  const top = side === "below" ? anchor.bottom + GAP : anchor.top - GAP - maxHeight;
  return { left, top, maxWidth, maxHeight };
}

function visibleArea(container: Element | null) {
  const area = viewportArea();
  for (let ancestor = container; ancestor !== null; ancestor = ancestor.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(ancestor);
    if (CLIPPING_OVERFLOW.test(overflowX) || CLIPPING_OVERFLOW.test(overflowY)) {
      const rect = ancestor.getBoundingClientRect();
      area.left = Math.max(area.left, rect.left);
      area.top = Math.max(area.top, rect.top);
      area.right = Math.min(area.right, rect.right);
      area.bottom = Math.min(area.bottom, rect.bottom);
    }
  }
  return area;
}
