import { useEventListener } from "@vueuse/core";
import { onBeforeUnmount, type Ref } from "vue";

export const REORDER_ITEM = "data-reorder-item";
export const REORDER_FOLLOWS = "data-reorder-follows";
const REORDER_STATE = "data-reorder";
const AUTO_SCROLL_EDGE = 48;
const AUTO_SCROLL_SPEED = 12;

export type ReorderAxis = "x" | "y";

interface Slot {
  top: number;
  height: number;
}

interface Drag {
  pointerId: number;
  item: HTMLElement;
  items: HTMLElement[];
  followers: HTMLElement[][];
  slots: Slot[];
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

function center(slot: Slot) {
  return slot.top + slot.height / 2;
}

function targetIndex(slots: readonly Slot[], from: number, draggedCenter: number) {
  let to = from;
  slots.forEach((slot, index) => {
    if ((index < from && draggedCenter < center(slot) && index < to) || (index > from && draggedCenter > center(slot))) {
      to = index;
    }
  });
  return to;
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

  function update(current: Drag) {
    const slot = current.slots[current.from];
    if (slot === undefined) {
      return;
    }
    const { translate } = axis();
    const moved = offset(current);
    place(current, current.from, translate(moved));
    current.to = targetIndex(current.slots, current.from, center(slot) + moved);
    current.items.forEach((item, index) => {
      if (item === current.item) {
        return;
      }
      const shiftsUp = index > current.from && index <= current.to;
      const shiftsDown = index < current.from && index >= current.to;
      place(current, index, shiftsUp ? translate(-current.step) : shiftsDown ? translate(current.step) : "");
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
    const rects = items.map((candidate) => candidate.getBoundingClientRect());
    const scroller = scrollParent(item, metrics);
    const slots = rects.map((rect) => ({ top: metrics.start(rect) + metrics.scroll(scroller), height: metrics.size(rect) }));
    const from = items.indexOf(item);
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
      followers: items.map((candidate) => followersOf(candidate, scroller)),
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
    items.forEach((candidate, index) => {
      const state = candidate === item ? "dragging" : "shifting";
      [candidate, ...(drag?.followers[index] ?? [])].forEach((element) => element.setAttribute(REORDER_STATE, state));
    });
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
