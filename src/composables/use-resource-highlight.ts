import { nextTick, watch, type Ref } from "vue";

import { pulse } from "@/components/ui/pulse";

export const RESOURCE_KEY = "data-resource-key";

export function useResourceHighlight(root: Readonly<Ref<HTMLElement | null>>, keys: () => readonly string[] | undefined) {
  watch(
    keys,
    async (next) => {
      if (next === undefined || next.length === 0) {
        return;
      }
      await nextTick();
      requestAnimationFrame(() => {
        const rows = next.flatMap((key) => root.value?.querySelector(`[${RESOURCE_KEY}="${CSS.escape(key)}"]`) ?? []);
        rows[0]?.scrollIntoView({ block: "center", behavior: "smooth" });
        rows.forEach((row) => pulse(row));
      });
    },
    { immediate: true, flush: "post" },
  );
}
