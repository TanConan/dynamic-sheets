import { ref } from "vue";

export function useExpandedKeys() {
  const expanded = ref(new Set<string>());

  function isExpanded(key: string) {
    return expanded.value.has(key);
  }

  function setExpanded(key: string, open: boolean) {
    const next = new Set(expanded.value);
    if (open) {
      next.add(key);
    } else {
      next.delete(key);
    }
    expanded.value = next;
  }

  return { isExpanded, setExpanded };
}
