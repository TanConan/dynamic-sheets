import { computed } from "vue";

import { colorVariable, colorVariableName, contrastVariable, contrastVariableName } from "@/components/sheet/sheet-style";
import { contrastColorKey, darkColor, renderedHex, themeColors, type SheetColor } from "@/model/sheet-colors";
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

  function hexOf(key: string) {
    const color = sheetStore.findColor(key);
    return color === undefined ? "#000000" : renderedHex(color, settings.sheetDark);
  }

  const colorVariables = computed(() => {
    const paper = hexOf("paper");
    const ink = hexOf("ink");
    return {
      ...Object.fromEntries(themeColors(sheetStore.colors).map((color) => [`--sheet-${color.key}`, renderedColor(color)])),
      ...Object.fromEntries(sheetStore.colors.map((color) => [colorVariableName(color.key), renderedColor(color)])),
      ...Object.fromEntries(
        sheetStore.colors.map((color) => [
          contrastVariableName(color.key),
          colorVariable(contrastColorKey(renderedHex(color, settings.sheetDark), paper, ink)),
        ]),
      ),
      "--sheet-on-fill": contrastVariable("primary"),
    };
  });

  return { renderedColor, renderedColorOf, colorVariables };
}
