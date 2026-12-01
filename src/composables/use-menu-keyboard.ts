import { useEventListener } from "@vueuse/core";
import type { ShallowRef } from "vue";

const ITEM_SELECTOR = ":scope > li > [role^='menuitem']:not(:disabled), :scope > li > [role='group'] > li > [role^='menuitem']:not(:disabled)";

export function useMenuKeyboard(menu: Readonly<ShallowRef<HTMLElement | null>>, focusOnOpen: () => boolean = () => true) {
  const items = () => [...(menu.value?.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ?? [])];

  const focusItem = (index: number) => {
    const list = items();
    list.at(((index % list.length) + list.length) % list.length)?.focus();
  };

  useEventListener(menu, "toggle", (event: ToggleEvent) => {
    if (event.target === menu.value && event.newState === "open" && focusOnOpen()) {
      focusItem(0);
    }
  });

  useEventListener(menu, "keydown", (event: KeyboardEvent) => {
    if (!(event.target instanceof Element) || event.target.closest("[role='menu']") !== menu.value) {
      return;
    }

    const current = items().indexOf(event.target as HTMLElement);
    const targets: Record<string, number> = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: -1 };
    const target = targets[event.key];
    if (target !== undefined) {
      event.preventDefault();
      focusItem(target);
    }
  });
}

export function closeMenus(from: Element) {
  let popover = from.closest<HTMLElement>("[popover]");
  while (popover !== null) {
    if (popover.matches(":popover-open")) {
      popover.hidePopover();
    }
    popover = popover.parentElement?.closest<HTMLElement>("[popover]") ?? null;
  }
}
