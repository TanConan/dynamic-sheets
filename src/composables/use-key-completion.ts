import { computed, ref, shallowRef, useId } from "vue";

import type { CompletionListItem } from "@/components/ui/CompletionList.vue";
import { anchorAfterRender, type FloatingAnchor } from "@/components/ui/floating-position";
import { useCompletionResources } from "@/composables/use-completion-resources";
import { fuzzySearch } from "@/model/fuzzy-search";
import type { ReferenceColumnType } from "@/script";

const MAX_ITEMS = 50;

export function useKeyCompletion(accept: (input: HTMLInputElement, key: string) => void) {
  const resources = useCompletionResources();
  const listId = useId();
  const input = shallowRef<HTMLInputElement>();
  const tab = ref<ReferenceColumnType>();
  const query = ref("");
  const activeIndex = ref(0);
  const anchor = shallowRef<FloatingAnchor>();

  const previews = computed(() => ({
    color: new Map(resources.value.color.map((resource) => [resource.key, resource.preview])),
    icon: new Map(resources.value.icon.map((resource) => [resource.key, resource.preview])),
    image: new Map(resources.value.image.map((resource) => [resource.key, resource.preview])),
  }));

  const matches = computed(() =>
    tab.value === undefined
      ? []
      : fuzzySearch(resources.value[tab.value], query.value, (resource) => resource.key)
          .slice(0, MAX_ITEMS)
          .map((match) => match.item),
  );

  const items = computed((): CompletionListItem[] =>
    matches.value.map((resource, index) => ({
      id: `${listId}-${index}`,
      label: resource.key,
      ...(resource.preview === undefined ? {} : { preview: resource.preview }),
    })),
  );

  const activeId = computed(() => (anchor.value === undefined ? undefined : items.value[activeIndex.value]?.id));

  function previewOf(referenceTab: ReferenceColumnType, key: string | null) {
    return key === null ? undefined : previews.value[referenceTab].get(key.trim());
  }

  async function update(target: HTMLInputElement, referenceTab: ReferenceColumnType) {
    input.value = target;
    tab.value = referenceTab;
    query.value = target.value;
    activeIndex.value = 0;
    const placed = await anchorAfterRender(() => target.getBoundingClientRect());
    if (input.value === target) {
      anchor.value = placed;
    }
  }

  function close() {
    anchor.value = undefined;
    input.value = undefined;
  }

  function isOpenFor(target: EventTarget | null) {
    return anchor.value !== undefined && target === input.value && items.value.length > 0;
  }

  function select(index: number) {
    const target = input.value;
    const item = matches.value[index];
    close();
    if (target !== undefined && item !== undefined) {
      accept(target, item.key);
    }
  }

  function handleKeydown(event: KeyboardEvent): boolean {
    if (!isOpenFor(event.target)) {
      return false;
    }
    const count = items.value.length;
    switch (event.key) {
      case "ArrowDown":
        activeIndex.value = (activeIndex.value + 1) % count;
        break;
      case "ArrowUp":
        activeIndex.value = (activeIndex.value - 1 + count) % count;
        break;
      case "Enter":
      case "Tab":
        select(activeIndex.value);
        break;
      case "Escape":
        close();
        break;
      default:
        return false;
    }
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  return { listId, items, activeIndex, activeId, anchor, previewOf, update, close, isOpenFor, select, handleKeydown };
}
