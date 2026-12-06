import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import { useSettingsStore } from "@/stores/settings-store";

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
    settings.$patch({ autosave: "yes" as unknown as boolean, editorTheme: "sepia" as "dark", sheetTheme: 3 as unknown as "dark" });
    settings.sanitize();
    expect(settings.autosave).toBe(true);
    expect(settings.editorTheme).toBe("system");
    expect(settings.sheetTheme).toBe("light");
  });
});
