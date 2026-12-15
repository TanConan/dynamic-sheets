import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { useGroupStore } from "@/stores/group-store";
import { useHistoryStore } from "@/stores/history-store";
import { useSheetStore } from "@/stores/sheet-store";

function setup() {
  const sheet = useSheetStore();
  const pageId = sheet.pages[0]?.id ?? "";
  const add = (x: number) => {
    const element = sheet.addElement(pageId, "number", { x, y: 0 });
    if (element === undefined) {
      throw new Error("Element was not added");
    }
    return element;
  };
  return { sheet, groups: useGroupStore(), history: useHistoryStore(), add };
}

describe("group store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("adds an empty named group with the first free key as one undo step", () => {
    const { sheet, groups, history } = setup();
    groups.add();
    expect(groups.key).toBe("group_1");
    groups.visibleWhen = "true";
    groups.save();
    expect(sheet.groups).toMatchObject([{ key: "group_1", visibleWhen: "true" }]);
    expect(groups.isEditing).toBe(false);
    history.undo();
    expect(sheet.groups).toEqual([]);
  });

  it("names an anonymous group with a required key and keeps its elements", () => {
    const { sheet, groups, history, add } = setup();
    const [a, b] = [add(0), add(3)];
    const groupId = sheet.groupElements([a.id, b.id]);
    history.commit();

    groups.editById(groupId);
    expect(groups.isNaming).toBe(true);
    expect(groups.keyProblem).toBe("required");
    groups.save();
    expect(groups.isEditing).toBe(true);

    groups.key = "spells";
    groups.save();
    expect(sheet.findGroup("spells")?.id).toBe(groupId);
    expect(groups.usesOf("spells").map((use) => (use.kind === "member" ? use.elementId : ""))).toEqual([a.id, b.id]);
  });

  it("renames a group and asks before removing one with elements", () => {
    const { sheet, groups, add } = setup();
    const element = add(0);
    sheet.addGroup({ id: "g", key: "spells", visibleWhen: "" });
    sheet.setElementGroup([element.id], "g");

    groups.edit("spells");
    groups.key = "magic";
    expect(groups.keyProblem).toBeUndefined();
    groups.save();
    expect(sheet.findGroup("magic")?.id).toBe("g");

    groups.edit("magic");
    groups.remove();
    expect(groups.confirmingRemoval).toBe(true);
    groups.confirmRemove();
    expect(sheet.groups).toEqual([]);
    expect(sheet.findElement(element.id)?.group).toBeNull();
  });

  it("checks the draft condition against the sheet", () => {
    const { groups } = setup();
    groups.add();
    groups.visibleWhen = "1 + 1";
    expect(groups.conditionErrors.map((error) => error.code)).toEqual(["expectedType"]);
    groups.visibleWhen = "";
    expect(groups.conditionErrors).toEqual([]);
  });
});
