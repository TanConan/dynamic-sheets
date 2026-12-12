export interface ReorderSlot {
  top: number;
  height: number;
}

function center(slot: ReorderSlot) {
  return slot.top + slot.height / 2;
}

export function reorderTarget(slots: readonly ReorderSlot[], from: number, offset: number) {
  const dragged = slots[from];
  if (dragged === undefined) {
    return from;
  }
  const start = dragged.top + offset;
  const end = start + dragged.height;
  let to = from;
  slots.forEach((slot, index) => {
    if ((index < from && start < center(slot) && index < to) || (index > from && end > center(slot))) {
      to = index;
    }
  });
  return to;
}

export function gapNeighbors(count: number, from: number, to: number) {
  const others = Array.from({ length: count }, (_, index) => index).filter((index) => index !== from);
  return { before: others[to - 1], after: others[to] };
}

export function lastAfterMove(count: number, from: number, to: number) {
  return to === count - 1 ? from : count - 1 === from ? count - 2 : count - 1;
}

export function targetStart(slots: readonly ReorderSlot[], from: number, to: number) {
  const dragged = slots[from];
  const target = slots[to];
  if (dragged === undefined || target === undefined) {
    return 0;
  }
  return to > from ? target.top + target.height - dragged.height : target.top;
}
