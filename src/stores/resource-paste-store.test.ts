import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { createElement } from "@/model/elements";
import type { ResourceKind } from "@/model/resources";
import type { Sheet } from "@/model/sheet";
import { useDesignStore } from "@/stores/design-store";
import { useDialogStore } from "@/stores/dialog-store";
import { useHistoryStore } from "@/stores/history-store";
import { useResourcePasteStore } from "@/stores/resource-paste-store";
import { useSheetStore } from "@/stores/sheet-store";

const stored = vi.hoisted(() => new WeakMap<object, Record<string, unknown>>());

vi.mock("@/model/resource-kinds", () => {
  const swatches: ResourceKind = {
    tab: "swatch",
    referenceTab: "color",
    schema: z.object({ value: z.string() }),
    resourcesOf: (sheet: Sheet) => stored.get(sheet) ?? {},
    add: (sheet: Sheet, key: string, content: unknown) => {
      stored.set(sheet, { ...stored.get(sheet), [key]: content });
    },
    renameReferences: (content: unknown) => content,
  };
  return { RESOURCE_KINDS: [swatches] };
});

function setup() {
  const sheet = useSheetStore();
  const design = useDesignStore();
  const dialogs = useDialogStore();
  const history = useHistoryStore();
  const resourcePaste = useResourcePasteStore();
  const pageId = sheet.pages[0]?.id ?? "";
  stored.set(sheet.sheet, { red: { value: "#e00" }, blue: { value: "#00f" } });
  const paste = (resources: Record<string, Record<string, unknown>>, content = "") =>
    design.paste(
      { elements: [{ ...createElement("text", { x: 0, y: 0 }), content }], values: {}, resources },
      { kind: "cell", pageId, position: { x: 2, y: 2 } },
    );
  return { sheet, dialogs, history, resourcePaste, paste };
}

describe("resource paste store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("pastes right away without a dialog when no resource needs a decision", () => {
    const { sheet, dialogs, history, paste } = setup();
    paste({ swatch: { blue: { value: "#00f" } }, unknown: { x: {} } });
    expect(dialogs.current).toBeNull();
    expect(sheet.elements).toHaveLength(1);
    expect(history.canUndo).toBe(true);
  });

  it("opens the dialog after the paste and applies the paste and the choices as one step", () => {
    const { sheet, dialogs, history, resourcePaste, paste } = setup();
    paste({ swatch: { red: { value: "#f00" }, green: { value: "#0f0" } } });

    expect(dialogs.current).toEqual({ kind: "paste-resources" });
    expect(sheet.elements).toHaveLength(1);
    expect(history.canUndo).toBe(false);
    expect(resourcePaste.choices).toEqual({ "swatch.red": "existing", "swatch.green": "copy" });
    expect(resourcePaste.allChoice).toBeUndefined();

    resourcePaste.choose("swatch.red", "copy");
    expect(resourcePaste.allChoice).toBe("copy");
    resourcePaste.confirm();

    expect(dialogs.current).toBeNull();
    expect(stored.get(sheet.sheet)).toEqual({ red: { value: "#e00" }, blue: { value: "#00f" }, red_2: { value: "#f00" }, green: { value: "#0f0" } });
    expect(history.canUndo).toBe(true);
    history.undo();
    expect(sheet.elements).toHaveLength(0);
  });

  it("ignores unavailable choices and sets 'use existing' for all only where possible", () => {
    const { resourcePaste, paste } = setup();
    paste({ swatch: { red: { value: "#f00" }, green: { value: "#0f0" } } });

    resourcePaste.choose("swatch.green", "existing");
    expect(resourcePaste.choices["swatch.green"]).toBe("copy");
    expect(resourcePaste.canAnyUseExisting).toBe(true);

    resourcePaste.chooseAll("skip");
    resourcePaste.chooseAll("existing");
    expect(resourcePaste.choices).toEqual({ "swatch.red": "existing", "swatch.green": "skip" });
  });

  it("undoes the paste when the dialog is closed any other way", () => {
    const { sheet, dialogs, resourcePaste, paste } = setup();
    paste({ swatch: { green: { value: "#0f0" } } });
    expect(resourcePaste.canAnyUseExisting).toBe(false);

    dialogs.requestClose();
    expect(dialogs.current).toBeNull();
    expect(dialogs.confirmingDiscard).toBe(false);
    expect(sheet.elements).toHaveLength(0);
    expect(stored.get(sheet.sheet)).toEqual({ red: { value: "#e00" }, blue: { value: "#00f" } });
  });

  it("points the references of the pasted elements to renamed copies, and only theirs", () => {
    const { sheet, resourcePaste, paste } = setup();
    const pageId = sheet.pages[0]?.id ?? "";
    const existing = sheet.addElement(pageId, "text", { x: 10, y: 10 });
    sheet.updateElement(existing?.id ?? "", { content: "${#color.red}" });
    paste({ swatch: { red: { value: "#f00" } } }, "${#color.red} ${#color.blue}");

    resourcePaste.choose("swatch.red", "copy");
    resourcePaste.confirm();

    expect(sheet.elements.map((element) => (element.type === "text" ? element.content : ""))).toEqual(["${#color.red}", "${#color.red_2} ${#color.blue}"]);
  });
});
