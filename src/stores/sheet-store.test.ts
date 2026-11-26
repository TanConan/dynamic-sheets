import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { useSheetStore } from "@/stores/sheet-store";

function firstPageId(store: ReturnType<typeof useSheetStore>) {
  const page = store.pages[0];
  if (page === undefined) {
    throw new Error("Sheet has no pages");
  }
  return page.id;
}

describe("sheet store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("starts with an empty A4 sheet", () => {
    const store = useSheetStore();
    expect(store.pages).toHaveLength(1);
    expect(store.grid).toEqual({ columns: 42, rows: 59 });
  });

  it("adds elements with unique names on top of the stack and inside the grid", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const first = store.addElement(pageId, "number", { x: 41, y: 0 });
    const second = store.addElement(pageId, "number", { x: 0, y: 0 });

    expect(first).toMatchObject({ name: "number_1", x: 39, z: 0 });
    expect(second).toMatchObject({ name: "number_2", z: 1 });
    expect(store.elementNames).toEqual(["number_1", "number_2"]);
  });

  it("moves a group of elements without leaving the grid", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const left = store.addElement(pageId, "checkbox", { x: 0, y: 5 });
    const right = store.addElement(pageId, "checkbox", { x: 10, y: 5 });
    if (left === undefined || right === undefined) {
      throw new Error("Elements were not added");
    }

    store.moveElements([left.id, right.id], { x: -3, y: 2 });

    expect(store.findElement(left.id)).toMatchObject({ x: 0, y: 7 });
    expect(store.findElement(right.id)).toMatchObject({ x: 10, y: 7 });
  });

  it("removes elements together with their values and label references", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const input = store.addElement(pageId, "checkbox", { x: 0, y: 0 });
    const label = store.addElement(pageId, "label", { x: 2, y: 0 });
    if (input === undefined || label === undefined) {
      throw new Error("Elements were not added");
    }
    store.replaceElement({ ...label, for: input.id });
    store.setValue(input.id, true);

    store.removeElements([input.id]);

    expect(store.findElement(input.id)).toBeUndefined();
    expect(store.values).toEqual({});
    expect(store.findElement(label.id)).toMatchObject({ for: null });
  });

  it("clamps elements when the grid shrinks", () => {
    const store = useSheetStore();
    const element = store.addElement(firstPageId(store), "textarea", { x: 30, y: 50 });
    store.setCellSize(10);
    expect(store.grid).toEqual({ columns: 21, rows: 29 });
    expect(store.findElement(element?.id ?? "")).toMatchObject({ x: 9, y: 21, w: 12, h: 8 });
  });

  it("restacks elements while keeping their relative order", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const [a, b, c] = [0, 1, 2].map((x) => store.addElement(pageId, "checkbox", { x, y: 0 })?.id ?? "");

    store.bringToFront([a ?? "", b ?? ""]);
    expect([a, b, c].map((id) => store.findElement(id ?? "")?.z)).toEqual([3, 4, 2]);

    store.sendToBack([c ?? ""]);
    expect(store.findElement(c ?? "")?.z).toBe(-1);
  });

  it("keeps at least one page and moves pages", () => {
    const store = useSheetStore();
    const firstId = firstPageId(store);
    store.removePage(firstId);
    expect(store.pages).toHaveLength(1);

    const second = store.addPage();
    store.movePage(second.id, 0);
    expect(store.pages.map((page) => page.id)).toEqual([second.id, firstId]);

    store.removePage(firstId);
    expect(store.pages.map((page) => page.id)).toEqual([second.id]);
  });
});
