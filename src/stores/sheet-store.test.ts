import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { copiedElements } from "@/model/clipboard";
import { cloneElement, createElement, createOption, type ElementOfType } from "@/model/elements";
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

  it("updates single properties of an element and keeps it inside the grid", () => {
    const store = useSheetStore();
    const element = store.addElement(firstPageId(store), "number", { x: 0, y: 0 });
    store.updateElement(element?.id ?? "", { name: "quantity", w: 100 });
    expect(store.findElement(element?.id ?? "")).toMatchObject({ name: "quantity", w: 42 });
  });

  it("duplicates elements next to the originals with unique names and linked labels", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const input = store.addElement(pageId, "number", { x: 10, y: 5 });
    const label = store.addLabelFor(input?.id ?? "");
    if (input === undefined || label === undefined) {
      throw new Error("Elements were not added");
    }

    store.updateElement(input.id, { style: '{fontWeight: "bold"}' });
    const copies = store.duplicateElements([input.id, label.id]).map((id) => store.findElement(id));

    expect(copies).toHaveLength(2);
    const [inputCopy, labelCopy] = copies;
    expect(inputCopy).toMatchObject({ type: "number", name: "number_2", x: 11, y: 6 });
    expect(labelCopy).toMatchObject({ type: "label", for: inputCopy?.id, x: 5, y: 6 });
    expect(new Set(store.elements.map((element) => element.id)).size).toBe(4);

    const [secondCopy] = store.duplicateElements([input.id]).map((id) => store.findElement(id));
    expect(secondCopy).toMatchObject({ x: 12, y: 7 });
  });

  it("points references inside duplicated elements to the renamed copies", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const input = store.addElement(pageId, "number", { x: 0, y: 0 });
    const other = store.addElement(pageId, "number", { x: 0, y: 4 });
    const text = store.addElement(pageId, "text", { x: 10, y: 0 });
    store.updateElement(text?.id ?? "", { content: "${number_1 * number_2}" });
    store.updateElement(input?.id ?? "", { max: "number_2 + number_1" });

    const copies = store.duplicateElements([input?.id ?? "", text?.id ?? ""]).map((id) => store.findElement(id));

    expect(copies).toMatchObject([{ name: "number_3", max: "number_2 + number_3" }, { content: "${number_3 * number_2}" }]);
    expect(store.findElement(text?.id ?? "")).toMatchObject({ content: "${number_1 * number_2}" });
    expect(other).toBeDefined();
  });

  it("pastes elements on top with new ids, unique names and their values", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const input = store.addElement(pageId, "number", { x: 10, y: 5 });
    const label = store.addLabelFor(input?.id ?? "");
    store.setValue(input?.id ?? "", 4);
    const copied = [label?.id, input?.id].flatMap((id) => {
      const element = store.findElement(id ?? "");
      return element === undefined ? [] : [cloneElement(element)];
    });

    const pasted = store.pasteElements(pageId, copiedElements(copied, store.values)).map((id) => store.findElement(id));

    expect(pasted).toMatchObject([
      { type: "number", name: "number_2", x: 11, y: 6, z: 2 },
      { type: "label", x: 5, y: 6, z: 3 },
    ]);
    expect(pasted[1]).toMatchObject({ for: pasted[0]?.id, content: "number_1" });
    expect(store.values[pasted[0]?.id ?? ""]).toBe(4);

    const again = store.pasteElements(pageId, { elements: copied, values: {}, groups: [] }).map((id) => store.findElement(id));
    expect(again).toMatchObject([
      { name: "number_3", x: 12, y: 7 },
      { x: 6, y: 7 },
    ]);
  });

  it("pastes a group with its top-left corner at a cell and inside the grid", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const elements = [createElement("checkbox", { x: 4, y: 4 }), createElement("checkbox", { x: 8, y: 6 })];

    expect(store.pasteElements(pageId, { elements, values: {}, groups: [] }, { x: 0, y: 1 }).map((id) => store.findElement(id))).toMatchObject([
      { x: 0, y: 1 },
      { x: 4, y: 3 },
    ]);
    expect(store.pasteElements(pageId, { elements, values: {}, groups: [] }, { x: 40, y: 0 }).map((id) => store.findElement(id))).toMatchObject([
      { x: 37, y: 0 },
      { x: 41, y: 2 },
    ]);
  });

  it("keeps pasted labels pointing to existing elements and drops unknown targets", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const input = store.addElement(pageId, "checkbox", { x: 10, y: 0 });
    const label = createElement("label", { x: 0, y: 0 });

    const [kept, dropped] = store
      .pasteElements(pageId, {
        elements: [
          { ...label, for: input?.id ?? null },
          { ...label, id: "other", for: "missing" },
        ],
        values: {},
        groups: [],
      })
      .map((id) => store.findElement(id));

    expect(kept).toMatchObject({ for: input?.id });
    expect(dropped).toMatchObject({ for: null });
  });

  it("duplicates values and renames the declarations of copied textareas", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const notes = store.addElement(pageId, "textarea", { x: 0, y: 0 });
    const check = store.addElement(pageId, "checkbox", { x: 10, y: 0 });
    const text = store.addElement(pageId, "text", { x: 20, y: 0 });
    store.setValue(notes?.id ?? "", "@{damage = 3} ${damage + other}");
    store.setValue(check?.id ?? "", true);
    store.updateElement(text?.id ?? "", { content: "${damage}" });

    const [notesCopy, checkCopy, textCopy] = store.duplicateElements([notes?.id ?? "", check?.id ?? "", text?.id ?? ""], ["damage", "other", "checkbox_1"]);

    expect(store.values[notesCopy ?? ""]).toBe("@{damage_2 = 3} ${damage_2 + other}");
    expect(store.values[checkCopy ?? ""]).toBe(true);
    expect(store.findElement(textCopy ?? "")).toMatchObject({ content: "${damage_2}" });
    expect(store.values[notes?.id ?? ""]).toBe("@{damage = 3} ${damage + other}");
  });

  it("gives duplicated options new ids", () => {
    const store = useSheetStore();
    const select = store.addElement(firstPageId(store), "choice", { x: 0, y: 0 });
    store.updateElement(select?.id ?? "", { options: [createOption("a", "A"), createOption("b", "B")] });

    const [copyId] = store.duplicateElements([select?.id ?? ""]);
    const original = store.findElement(select?.id ?? "");
    const copy = store.findElement(copyId ?? "");
    if (original?.type !== "choice" || copy?.type !== "choice") {
      throw new Error("Select was not duplicated");
    }

    expect(copy.options.map((option) => option.key)).toEqual(["a", "b"]);
    expect(copy.options.some((option) => original.options.some((candidate) => candidate.id === option.id))).toBe(false);
  });

  it("adds a label left of an element, or above it when there is no room", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const right = store.addElement(pageId, "checkbox", { x: 10, y: 5 });
    const left = store.addElement(pageId, "textarea", { x: 0, y: 5 });

    expect(store.addLabelFor(right?.id ?? "")).toMatchObject({ x: 4, y: 5, w: 6, h: 1, for: right?.id, content: "checkbox_1" });
    expect(store.addLabelFor(left?.id ?? "")).toMatchObject({ x: 0, y: 3, w: 12, h: 2, for: left?.id, content: "" });
  });

  it("numbers new pages once and keeps their names when pages are reordered", () => {
    const store = useSheetStore();
    const first = store.pages[0];
    const second = store.addPage();
    const third = store.addPage();
    expect([first?.name, second.name, third.name]).toEqual(["Page 1", "Page 2", "Page 3"]);

    store.movePage(third.id, 0);
    expect(store.pages.map((page) => page.name)).toEqual(["Page 3", "Page 1", "Page 2"]);

    store.removePage(first?.id ?? "");
    expect(store.addPage().name).toBe("Page 4");

    store.renamePage(second.id, "Inventory");
    store.setPageNameVisible(second.id, false);
    expect(store.findPage(second.id)).toMatchObject({ name: "Inventory", showName: false });
    expect(third.showName).toBe(true);
  });

  it("manages options and forgets the stored value of a removed option", () => {
    const store = useSheetStore();
    const select = store.addElement(firstPageId(store), "choice", { x: 0, y: 0 });
    const id = select?.id ?? "";
    store.addOption(id, "First");
    store.addOption(id, "Second");
    const options = () => (store.findElement(id) as ElementOfType<"choice">).options;
    const [first, second] = options();
    expect(options().map((option) => option.key)).toEqual(["option_1", "option_2"]);

    store.moveOption(id, second?.id ?? "", 0);
    store.setOptionLabel(id, first?.id ?? "", "Renamed");
    expect(options().map((option) => [option.key, option.label])).toEqual([
      ["option_2", "Second"],
      ["option_1", "Renamed"],
    ]);

    store.setValue(id, "option_1");
    store.setOptionKey(id, first?.id ?? "", "one");
    expect(store.values[id]).toBe("one");
    store.removeOption(id, first?.id ?? "");
    expect(options().map((option) => option.key)).toEqual(["option_2"]);
    expect(store.values).not.toHaveProperty(id);
  });

  it("renames references in every script field", () => {
    const store = useSheetStore();
    const pageId = firstPageId(store);
    const label = store.addElement(pageId, "label", { x: 0, y: 0 });
    const number = store.addElement(pageId, "number", { x: 0, y: 5 });
    const select = store.addElement(pageId, "choice", { x: 0, y: 10 });
    const notes = store.addElement(pageId, "textarea", { x: 0, y: 15 });
    store.updateElement(label?.id ?? "", { content: "Level ${level}" });
    store.updateElement(number?.id ?? "", { min: "level", max: "${level * 2}", step: "1" });
    store.updateElement(select?.id ?? "", { options: [createOption("a", "${level} A")] });
    store.setValue(notes?.id ?? "", "@{hp = level * 8} @{rolls = 1; max: level}");

    store.renameReferences({ kind: "variable", from: "level", to: "tier" });

    expect(store.findElement(label?.id ?? "")).toMatchObject({ content: "Level ${tier}" });
    expect(store.findElement(number?.id ?? "")).toMatchObject({ min: "tier", max: "${tier * 2}", step: "1" });
    expect(store.findElement(select?.id ?? "")).toMatchObject({ options: [{ key: "a", label: "${tier} A" }] });
    expect(store.values[notes?.id ?? ""]).toBe("@{hp = tier * 8} @{rolls = 1; max: tier}");
  });

  describe("groups", () => {
    function setupGroup() {
      const store = useSheetStore();
      const pageId = firstPageId(store);
      const add = (x: number) => {
        const element = store.addElement(pageId, "number", { x, y: 0 });
        if (element === undefined) {
          throw new Error("Element was not added");
        }
        return element;
      };
      return { store, pageId, add };
    }

    it("dissolves an anonymous group that keeps fewer than two elements", () => {
      const { store, add } = setupGroup();
      const [a, b, c] = [add(0), add(3), add(6)];
      const groupId = store.groupElements([a.id, b.id, c.id]);

      store.removeElements([a.id]);
      expect(store.membersOfGroup(groupId).map((element) => element.id)).toEqual([b.id, c.id]);

      store.setElementGroup([b.id], null);
      expect(store.findElement(c.id)?.group).toBeNull();
    });

    it("keeps an empty named group and ungroups the elements of a removed one", () => {
      const { store, add } = setupGroup();
      const [a, b] = [add(0), add(3)];
      store.addGroup({ id: "g", key: "spells", visibleWhen: "" });
      store.setElementGroup([a.id, b.id], "g");

      store.removeElements([a.id, b.id]);
      expect(store.findGroup("spells")).toBeDefined();

      const c = add(6);
      store.setElementGroup([c.id], "g");
      store.removeGroup("spells");
      expect(store.groups).toEqual([]);
      expect(store.findElement(c.id)?.group).toBeNull();
    });

    it("drops elements from their group when they move to another page without it", () => {
      const { store, add } = setupGroup();
      const [a, b, c] = [add(0), add(3), add(6)];
      const groupId = store.groupElements([a.id, b.id, c.id]);
      const other = store.addPage();

      store.moveElements([a.id], { x: 0, y: 0 }, other.id);
      expect(store.findElement(a.id)?.group).toBeNull();
      expect(store.membersOfGroup(groupId)).toHaveLength(2);

      store.moveElements([b.id, c.id], { x: 0, y: 0 }, other.id);
      expect(store.membersOfGroup(groupId)).toHaveLength(2);
    });

    it("gives duplicates new groups and named copies a free key", () => {
      const { store, add } = setupGroup();
      const [a, b, c] = [add(0), add(3), add(6)];
      const anonymous = store.groupElements([a.id, b.id]);
      store.addGroup({ id: "g", key: "spells", visibleWhen: "number_3 > 1" });
      store.setElementGroup([c.id], "g");

      const copies = store.duplicateElements([a.id, b.id, c.id]).map((id) => store.findElement(id));
      const [copyA, copyB, copyC] = copies;
      expect(copyA?.group).not.toBe(anonymous);
      expect(copyA?.group).toBe(copyB?.group);
      expect(store.groups.map((group) => group.key)).toEqual(["spells", "spells_2"]);
      expect(store.findGroup("spells_2")).toMatchObject({ id: copyC?.group, visibleWhen: "number_6 > 1" });

      const [single] = store.duplicateElements([a.id]).map((id) => store.findElement(id));
      expect(single?.group).toBeNull();
    });

    it("pastes the groups carried by the clipboard as new groups", () => {
      const { store, pageId, add } = setupGroup();
      const [a, b] = [add(0), add(3)];
      store.addGroup({ id: "g", key: "spells", visibleWhen: "" });
      store.setElementGroup([a.id, b.id], "g");
      const copied = copiedElements(
        [a, b].map((element) => cloneElement(element)),
        store.values,
        store.groups,
      );

      const pasted = store.pasteElements(pageId, copied).map((id) => store.findElement(id));
      expect(copied.groups).toEqual([{ id: "g", key: "spells", visibleWhen: "" }]);
      expect(store.findGroup("spells_2")?.id).toBe(pasted[0]?.group);
      expect(pasted[1]?.group).toBe(pasted[0]?.group);
    });

    it("renames variables in the conditions of elements and groups", () => {
      const { store, add } = setupGroup();
      const element = add(0);
      store.updateElement(element.id, { visibleWhen: "number_1 > 2" });
      store.addGroup({ id: "g", key: "spells", visibleWhen: "number_1 == 1" });

      store.renameVariable("number_1", "level");
      expect(store.findElement(element.id)?.visibleWhen).toBe("level > 2");
      expect(store.findGroup("spells")?.visibleWhen).toBe("level == 1");
    });
  });
});
