import { useEventListener } from "@vueuse/core";
import { onBeforeUnmount, type Ref } from "vue";

export const REORDER_ITEM = "data-reorder-item";
const REORDER_STATE = "data-reorder";
const AUTO_SCROLL_EDGE = 48;
const AUTO_SCROLL_SPEED = 12;

interface Slot {
  top: number;
  height: number;
}

interface Drag {
  pointerId: number;
  item: HTMLElement;
  items: HTMLElement[];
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

function scrollParent(element: HTMLElement): HTMLElement {
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if ((overflowY === "auto" || overflowY === "scroll") && parent.scrollHeight > parent.clientHeight) {
      return parent;
    }
  }
  return document.scrollingElement as HTMLElement;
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

export function useReorderDrag(handle: Readonly<Ref<HTMLElement | null>>, onDrop: (to: number) => void) {
  let drag: Drag | undefined;

  function offset(current: Drag) {
    const slot = current.slots[current.from];
    const first = current.slots[0];
    const last = current.slots.at(-1);
    if (slot === undefined || first === undefined || last === undefined) {
      return 0;
    }
    const moved = current.pointerY - current.startY + current.scroller.scrollTop - current.startScroll;
    return Math.min(Math.max(moved, first.top - slot.top), last.top + last.height - slot.top - slot.height);
  }

  function update(current: Drag) {
    const slot = current.slots[current.from];
    if (slot === undefined) {
      return;
    }
    const moved = offset(current);
    current.item.style.translate = `0 ${moved}px`;
    current.to = targetIndex(current.slots, current.from, center(slot) + moved);
    current.items.forEach((item, index) => {
      if (item === current.item) {
        return;
      }
      const shiftsUp = index > current.from && index <= current.to;
      const shiftsDown = index < current.from && index >= current.to;
      item.style.translate = shiftsUp ? `0 ${-current.step}px` : shiftsDown ? `0 ${current.step}px` : "";
    });
  }

  function autoScroll() {
    const current = drag;
    if (current === undefined) {
      return;
    }
    const bounds = current.scroller === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : current.scroller.getBoundingClientRect();
    const speed =
      current.pointerY < bounds.top + AUTO_SCROLL_EDGE ? -AUTO_SCROLL_SPEED : current.pointerY > bounds.bottom - AUTO_SCROLL_EDGE ? AUTO_SCROLL_SPEED : 0;
    if (speed !== 0) {
      current.scroller.scrollTop += speed;
      update(current);
    }
    current.frame = requestAnimationFrame(autoScroll);
  }

  function start(event: PointerEvent) {
    const item = handle.value?.closest<HTMLElement>(`[${REORDER_ITEM}]`);
    if (!event.isPrimary || event.button !== 0 || item === null || item === undefined) {
      return;
    }
    const items = siblingItems(item);
    const rects = items.map((candidate) => candidate.getBoundingClientRect());
    const scroller = scrollParent(item);
    const slots = rects.map((rect) => ({ top: rect.top + scroller.scrollTop, height: rect.height }));
    const from = items.indexOf(item);
    const next = slots[from + 1] ?? slots[from - 1];
    const own = slots[from];
    if (own === undefined || next === undefined) {
      return;
    }
    event.preventDefault();
    handle.value?.setPointerCapture(event.pointerId);
    drag = {
      pointerId: event.pointerId,
      item,
      items,
      slots,
      from,
      to: from,
      step: Math.abs(next.top - own.top) - (next.top > own.top ? 0 : next.height - own.height),
      scroller,
      startY: event.clientY,
      startScroll: scroller.scrollTop,
      pointerY: event.clientY,
      frame: 0,
    };
    items.forEach((candidate) => candidate.setAttribute(REORDER_STATE, candidate === item ? "dragging" : "shifting"));
    drag.frame = requestAnimationFrame(autoScroll);
  }

  function move(event: PointerEvent) {
    if (drag?.pointerId === event.pointerId) {
      drag.pointerY = event.clientY;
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
    current.items.forEach((item) => {
      item.removeAttribute(REORDER_STATE);
      item.style.translate = "";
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
