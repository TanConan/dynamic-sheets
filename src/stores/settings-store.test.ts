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
    settings.$patch({ autosave: "yes" as unknown as boolean, editorTheme: "sepia" as "dark", sheetTheme: 3 as unknown as "dark", dialogHeight: -4 });
    settings.sanitize();
    expect(settings.autosave).toBe(true);
    expect(settings.editorTheme).toBe("system");
    expect(settings.sheetTheme).toBe("light");
    expect(settings.dialogHeight).toBeNull();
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
