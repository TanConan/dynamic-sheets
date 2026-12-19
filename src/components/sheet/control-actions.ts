import { inject, provide, type InjectionKey } from "vue";

import type { Span, Value } from "@/script";

export interface ControlActions {
  change(span: Span, value: Value): void;
  preview(span: Span, value: Value): void;
  cancel(): void;
  disabled(): boolean;
}

const CONTROL_ACTIONS: InjectionKey<ControlActions> = Symbol("controlActions");

export function provideControlActions(actions: ControlActions) {
  provide(CONTROL_ACTIONS, actions);
}

export function useControlActions() {
  return inject(CONTROL_ACTIONS, undefined);
}
