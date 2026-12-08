import { inject, provide, type InjectionKey } from "vue";

const TAG_TOOLTIPS: InjectionKey<boolean> = Symbol("tagTooltips");

export function provideStaticTags() {
  provide(TAG_TOOLTIPS, false);
}

export function useTagTooltips() {
  return inject(TAG_TOOLTIPS, true);
}
