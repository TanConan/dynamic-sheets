import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { MIN_DIALOG_HEIGHT, useSettingsStore } from "@/stores/settings-store";

describe("settings store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("follows the system in the editor and keeps the sheet light by default", () => {
    const settings = useSettingsStore();
    expect(settings.editorTheme).toBe("system");
    expect(settings.sheetTheme).toBe("light");
    expect(settings.sheetDark).toBe(false);
  });

  it("renders the sheet dark only with the dark theme or a dark system", () => {
    const settings = useSettingsStore();
    settings.setSheetTheme("dark");
    expect(settings.sheetDark).toBe(true);
    settings.setSheetTheme("system");
    expect(settings.sheetDark).toBe(false);
  });

  it("replaces invalid stored values with the defaults", () => {
    const settings = useSettingsStore();
    settings.$patch({
      autosave: "yes" as unknown as boolean,
      editorTheme: "sepia" as "dark",
      sheetTheme: 3 as unknown as "dark",
      dialogHeight: -4,
      dialogHeights: { table: 300, broken: 12, text: "tall" as unknown as number },
    });
    settings.sanitize();
    expect(settings.autosave).toBe(true);
    expect(settings.editorTheme).toBe("system");
    expect(settings.sheetTheme).toBe("light");
    expect(settings.dialogHeight).toBeNull();
    expect(settings.dialogHeights).toEqual({ table: 300 });
  });

  it("keeps a height of its own for a dialog with a height key", () => {
    const settings = useSettingsStore();
    settings.setDialogHeight(400);
    expect(settings.dialogHeightOf("edit-table")).toBeNull();
    settings.setDialogHeight(600.2, "edit-table");
    expect(settings.dialogHeightOf("edit-table")).toBe(600);
    expect(settings.dialogHeightOf()).toBe(400);
    settings.setDialogHeight(10, "edit-table");
    expect(settings.dialogHeightOf("edit-table")).toBe(MIN_DIALOG_HEIGHT);
  });

  it("keeps one dialog height for every resizable dialog, rounded and never below the minimum", () => {
    const settings = useSettingsStore();
    expect(settings.dialogHeight).toBeNull();
    settings.setDialogHeight(512.6);
    expect(settings.dialogHeight).toBe(513);
    settings.setDialogHeight(10);
    expect(settings.dialogHeight).toBe(MIN_DIALOG_HEIGHT);
  });
});
