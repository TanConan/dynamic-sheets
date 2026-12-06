import { nextTick, watch, type Ref } from "vue";

import { pulse } from "@/components/ui/pulse";

export const HIGHLIGHT_KEY = "data-highlight-key";

export function highlightIn(root: ParentNode, keys: readonly string[]) {
  const targets = keys.flatMap((key) => root.querySelector(`[${HIGHLIGHT_KEY}="${CSS.escape(key)}"]`) ?? []);
  targets[0]?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
  targets.forEach((target) => pulse(target));
}

export function useHighlight(root: Readonly<Ref<HTMLElement | null>>, keys: () => readonly string[] | undefined) {
  watch(
    keys,
    async (next) => {
      if (next === undefined || next.length === 0) {
        return;
      }
      await nextTick();
      requestAnimationFrame(() => {
        if (root.value !== null) {
          highlightIn(root.value, next);
        }
      });
    },
    { immediate: true, flush: "post" },
  );
}
