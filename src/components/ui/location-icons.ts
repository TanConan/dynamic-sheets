import type { Component } from "vue";

import type { SheetLocation } from "@/persistence/locations";
import IconFile from "~icons/lucide/file";
import IconGlobe from "~icons/lucide/globe";

export const LOCATION_ICONS: Record<SheetLocation["kind"], Component> = {
  browser: IconGlobe,
  disk: IconFile,
};
