import { darkColor, type SheetColor } from "@/model/sheet-colors";
import { useSettingsStore } from "@/stores/settings-store";
import { useSheetStore } from "@/stores/sheet-store";

export function useRenderedColor() {
  const sheetStore = useSheetStore();
  const settings = useSettingsStore();

  function renderedColor(color: SheetColor) {
    return settings.sheetDark ? darkColor(color) : color.light;
  }

  function renderedColorOf(key: string) {
    const color = sheetStore.findColor(key);
    return color === undefined ? undefined : renderedColor(color);
  }

  return { renderedColor, renderedColorOf };
}
