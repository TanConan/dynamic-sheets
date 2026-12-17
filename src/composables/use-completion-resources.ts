import { computed } from "vue";

import { useRenderedColor } from "@/composables/use-rendered-color";
import { BUILT_IN_ICONS } from "@/model/built-in-icons";
import type { CompletionResources } from "@/script/completion";
import { useIconStore } from "@/stores/icon-store";
import { useImageStore } from "@/stores/image-store";
import { useSheetStore } from "@/stores/sheet-store";

export function useCompletionResources() {
  const sheetStore = useSheetStore();
  const icons = useIconStore();
  const images = useImageStore();
  const { renderedColor } = useRenderedColor();

  return computed((): CompletionResources => ({
    color: sheetStore.colors.map((color) => ({ key: color.key, preview: { kind: "color", color: renderedColor(color) } })),
    icon: [...sheetStore.icons, ...BUILT_IN_ICONS].map((icon) => ({ key: icon.key, preview: { kind: "icon", image: icons.imageOf(icon.key) ?? "none" } })),
    image: sheetStore.images.map((image) => {
      const url = images.urlOf(image.key);
      return { key: image.key, ...(url === undefined ? {} : { preview: { kind: "image", url } }) };
    }),
    tables: sheetStore.tables.map((table) => ({ key: table.key, columns: table.columns.map(({ key, label }) => ({ key, label })) })),
    styles: sheetStore.styles.map((style) => ({ key: style.key })),
  }));
}
