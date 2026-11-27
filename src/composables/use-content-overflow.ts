import { useMutationObserver, useResizeObserver } from "@vueuse/core";
import { nextTick, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type ShallowRef } from "vue";

const OVERFLOW_TOLERANCE = 1;

export function useContentOverflow(root: Readonly<ShallowRef<HTMLElement | null>>, enabled: MaybeRefOrGetter<boolean>) {
  const overflowing = ref(false);

  function measure() {
    const element = root.value;
    if (!toValue(enabled) || element === null) {
      overflowing.value = false;
      return;
    }
    overflowing.value = [...element.querySelectorAll<HTMLElement>("[data-scroll-container]")].some(
      (container) => container.scrollHeight > container.clientHeight + OVERFLOW_TOLERANCE || container.scrollWidth > container.clientWidth + OVERFLOW_TOLERANCE,
    );
  }

  useResizeObserver(root, measure);
  useMutationObserver(root, measure, { subtree: true, childList: true, characterData: true });
  watch(
    () => toValue(enabled),
    () => nextTick(measure),
  );
  onMounted(measure);

  return overflowing;
}
