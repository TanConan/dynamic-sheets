import { useEventListener } from "@vueuse/core";
import { onBeforeUnmount, type Ref } from "vue";

import { gapNeighbors, lastAfterMove, reorderTarget, targetStart, type ReorderSlot } from "@/composables/reorder-target";

export const REORDER_ITEM = "data-reorder-item";
export const REORDER_FOLLOWS = "data-reorder-follows";
const REORDER_STATE = "data-reorder";
const REORDER_GAP = "data-reorder-gap";
const REORDER_IN_PLACE = "data-reorder-in-place";
const REORDER_LAST = "data-reorder-last";
const AUTO_SCROLL_EDGE = 48;
const AUTO_SCROLL_SPEED = 12;

export type ReorderAxis = "x" | "y";

interface Drag {
  pointerId: number;
  item: HTMLElement;
  items: HTMLElement[];
  followers: HTMLElement[][];
  slots: ReorderSlot[];
  from: number;
  to: number;
  step: number;
  scroller: HTMLElement;
  startY: number;
  startScroll: number;
  pointerY: number;
  frame: number;
}

interface AxisMetrics {
  start(rect: DOMRect): number;
  size(rect: DOMRect): number;
  pointer(event: PointerEvent): number;
  scroll(element: Element): number;
  setScroll(element: Element, value: number): void;
  overflows(element: HTMLElement): boolean;
  bounds(element: Element): { start: number; end: number };
  translate(offset: number): string;
}

const AXES: Record<ReorderAxis, AxisMetrics> = {
  y: {
    start: (rect) => rect.top,
    size: (rect) => rect.height,
    pointer: (event) => event.clientY,
    scroll: (element) => element.scrollTop,
    setScroll: (element, value) => {
      element.scrollTop = value;
    },
    overflows: (element) => scrolls(getComputedStyle(element).overflowY) && element.scrollHeight > element.clientHeight,
    bounds: (element) => {
      const rect = element === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : element.getBoundingClientRect();
      return { start: rect.top, end: rect.bottom };
    },
    translate: (offset) => `0 ${offset}px`,
  },
  x: {
    start: (rect) => rect.left,
    size: (rect) => rect.width,
    pointer: (event) => event.clientX,
    scroll: (element) => element.scrollLeft,
    setScroll: (element, value) => {
      element.scrollLeft = value;
    },
    overflows: (element) => scrolls(getComputedStyle(element).overflowX) && element.scrollWidth > element.clientWidth,
    bounds: (element) => {
      const rect = element === document.scrollingElement ? { left: 0, right: window.innerWidth } : element.getBoundingClientRect();
      return { start: rect.left, end: rect.right };
    },
    translate: (offset) => `${offset}px 0`,
  },
};

function scrolls(overflow: string) {
  return overflow === "auto" || overflow === "scroll";
}

function scrollParent(element: HTMLElement, axis: AxisMetrics): HTMLElement {
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    if (axis.overflows(parent)) {
      return parent;
    }
  }
  return document.scrollingElement as HTMLElement;
}

function followersOf(item: HTMLElement, scroller: HTMLElement) {
  const key = item.getAttribute(REORDER_ITEM);
  return key === null || key === "" ? [] : [...scroller.querySelectorAll<HTMLElement>(`[${REORDER_FOLLOWS}="${CSS.escape(key)}"]`)];
}

function siblingItems(item: HTMLElement) {
  return [...(item.parentElement?.children ?? [])].filter(
    (candidate): candidate is HTMLElement => candidate instanceof HTMLElement && candidate.hasAttribute(REORDER_ITEM),
  );
}

export function useReorderDrag(handle: Readonly<Ref<HTMLElement | null>>, onDrop: (to: number) => void, axisOf: () => ReorderAxis = () => "y") {
  let drag: Drag | undefined;

  function axis() {
    return AXES[axisOf()];
  }

  function place(current: Drag, index: number, translate: string) {
    const item = current.items[index];
    if (item !== undefined) {
      item.style.translate = translate;
    }
    current.followers[index]?.forEach((follower) => {
      follower.style.translate = translate;
    });
  }

  function offset(current: Drag) {
    const slot = current.slots[current.from];
    const first = current.slots[0];
    const last = current.slots.at(-1);
    if (slot === undefined || first === undefined || last === undefined) {
      return 0;
    }
    const moved = current.pointerY - current.startY + axis().scroll(current.scroller) - current.startScroll;
    return Math.min(Math.max(moved, first.top - slot.top), last.top + last.height - slot.top - slot.height);
  }

  function mark(elements: readonly HTMLElement[], name: string, value: string | boolean) {
    elements.forEach((element) => {
      if (value === false) {
        element.removeAttribute(name);
      } else {
        element.setAttribute(name, value === true ? "" : value);
      }
    });
  }

  function elementsOf(current: Drag, index: number) {
    const item = current.items[index];
    return item === undefined ? [] : [item, ...(current.followers[index] ?? [])];
  }

  function update(current: Drag) {
    const { translate } = axis();
    const moved = offset(current);
    place(current, current.from, translate(moved));
    current.to = reorderTarget(current.slots, current.from, moved);
    const start = (current.slots[current.from]?.top ?? 0) + moved;
    const inPlace = Math.abs(start - targetStart(current.slots, current.from, current.to)) < 0.5;
    const gap = inPlace ? { before: undefined, after: undefined } : gapNeighbors(current.items.length, current.from, current.to);
    const last = lastAfterMove(current.items.length, current.from, current.to);
    const dragged = elementsOf(current, current.from);
    mark(dragged, REORDER_IN_PLACE, inPlace);
    mark(dragged, REORDER_LAST, inPlace && last === current.from);
    current.items.forEach((item, index) => {
      if (item === current.item) {
        return;
      }
      const shiftsUp = index > current.from && index <= current.to;
      const shiftsDown = index < current.from && index >= current.to;
      place(current, index, shiftsUp ? translate(-current.step) : shiftsDown ? translate(current.step) : "");
      const elements = elementsOf(current, index);
      mark(elements, REORDER_GAP, index === gap.before ? "end" : index === gap.after ? "start" : false);
      mark(elements, REORDER_LAST, index === last);
    });
  }

  function autoScroll() {
    const current = drag;
    if (current === undefined) {
      return;
    }
    const metrics = axis();
    const bounds = metrics.bounds(current.scroller);
    const speed =
      current.pointerY < bounds.start + AUTO_SCROLL_EDGE ? -AUTO_SCROLL_SPEED : current.pointerY > bounds.end - AUTO_SCROLL_EDGE ? AUTO_SCROLL_SPEED : 0;
    if (speed !== 0) {
      metrics.setScroll(current.scroller, metrics.scroll(current.scroller) + speed);
      update(current);
    }
    current.frame = requestAnimationFrame(autoScroll);
  }

  function start(event: PointerEvent) {
    const item = handle.value?.closest<HTMLElement>(`[${REORDER_ITEM}]`);
    if (!event.isPrimary || event.button !== 0 || item === null || item === undefined) {
      return;
    }
    const metrics = axis();
    const items = siblingItems(item);
    const from = items.indexOf(item);
    if (items.length < 2) {
      return;
    }
    const scroller = scrollParent(item, metrics);
    const followers = items.map((candidate) => followersOf(candidate, scroller));
    items.forEach((candidate, index) => {
      const state = candidate === item ? "dragging" : "shifting";
      [candidate, ...(followers[index] ?? [])].forEach((element) => element.setAttribute(REORDER_STATE, state));
    });
    const slots = items.map((candidate) => {
      const rect = candidate.getBoundingClientRect();
      return { top: metrics.start(rect) + metrics.scroll(scroller), height: metrics.size(rect) };
    });
    const next = slots[from + 1] ?? slots[from - 1];
    const own = slots[from];
    if (own === undefined || next === undefined) {
      return;
    }
    event.preventDefault();
    handle.value?.setPointerCapture(event.pointerId);
    const pointer = metrics.pointer(event);
    drag = {
      pointerId: event.pointerId,
      item,
      items,
      followers,
      slots,
      from,
      to: from,
      step: Math.abs(next.top - own.top) - (next.top > own.top ? 0 : next.height - own.height),
      scroller,
      startY: pointer,
      startScroll: metrics.scroll(scroller),
      pointerY: pointer,
      frame: 0,
    };
    drag.frame = requestAnimationFrame(autoScroll);
  }

  function move(event: PointerEvent) {
    if (drag?.pointerId === event.pointerId) {
      drag.pointerY = axis().pointer(event);
      update(drag);
    }
  }

  function finish(event: PointerEvent, dropped: boolean) {
    const current = drag;
    if (current?.pointerId !== event.pointerId) {
      return;
    }
    drag = undefined;
    cancelAnimationFrame(current.frame);
    [...current.items, ...current.followers.flat()].forEach((element) => {
      element.removeAttribute(REORDER_STATE);
      element.removeAttribute(REORDER_GAP);
      element.removeAttribute(REORDER_IN_PLACE);
      element.removeAttribute(REORDER_LAST);
      element.style.translate = "";
    });
    if (dropped && current.to !== current.from) {
      onDrop(current.to);
    }
  }

  useEventListener(handle, "pointerdown", start);
  useEventListener(handle, "pointermove", move);
  useEventListener(handle, "pointerup", (event: PointerEvent) => finish(event, true));
  useEventListener(handle, "pointercancel", (event: PointerEvent) => finish(event, false));
  onBeforeUnmount(() => {
    if (drag !== undefined) {
      cancelAnimationFrame(drag.frame);
    }
  });
}
