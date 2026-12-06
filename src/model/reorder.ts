import { clamp } from "@/model/clamp";

export function moveItem<Item>(items: Item[], item: Item, index: number) {
  const from = items.indexOf(item);
  if (from === -1) {
    return;
  }
  items.splice(from, 1);
  items.splice(clamp(index, 0, items.length), 0, item);
}
