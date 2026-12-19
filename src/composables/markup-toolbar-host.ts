import { inject, onScopeDispose, provide, shallowRef, watch, type InjectionKey } from "vue";

import type { MarkupAction, MarkupState } from "@/script";

export interface MarkupToolbarField {
  state(): MarkupState | undefined;
  sourceMode(): boolean;
  apply(action: MarkupAction): void;
  toggleSource(): void;
}

interface MarkupToolbarHost {
  attach(field: MarkupToolbarField): void;
  detach(field: MarkupToolbarField): void;
}

const MARKUP_TOOLBAR_HOST: InjectionKey<MarkupToolbarHost> = Symbol("markupToolbarHost");

export function provideMarkupToolbarHost() {
  const field = shallowRef<MarkupToolbarField>();
  provide(MARKUP_TOOLBAR_HOST, {
    attach(next) {
      field.value = next;
    },
    detach(current) {
      if (field.value === current) {
        field.value = undefined;
      }
    },
  });
  return field;
}

export function useMarkupToolbarField(field: MarkupToolbarField) {
  const host = inject(MARKUP_TOOLBAR_HOST, undefined);
  watch(
    () => field.state() !== undefined,
    (shown) => (shown ? host?.attach(field) : host?.detach(field)),
    { immediate: true },
  );
  onScopeDispose(() => host?.detach(field));
}
