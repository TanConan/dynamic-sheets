import { computed, useAttrs, type StyleValue } from "vue";

export function useForwardedAttrs() {
  const attrs = useAttrs();
  const rootClass = computed(() => attrs.class);
  const rootStyle = computed(() => attrs.style as StyleValue);
  const controlAttrs = computed(() => Object.fromEntries(Object.entries(attrs).filter(([name]) => name !== "class" && name !== "style")));
  return { attrs, rootClass, rootStyle, controlAttrs };
}
