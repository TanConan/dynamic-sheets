import { defineStore } from "pinia";
import { markRaw, shallowRef, type Component } from "vue";

import type { Tone } from "@/components/ui/types";
import { richMessageText, type RichMessage } from "@/i18n/rich-message";
import IconCircleAlert from "~icons/lucide/circle-alert";

export const TOAST_DURATION = 6000;
export const MAX_TOASTS = 3;

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastOptions {
  message: RichMessage;
  icon?: Component;
  tone?: Tone;
  duration?: number;
  action?: ToastAction;
  replaces?: string;
}

export interface Toast {
  id: number;
  replaces?: string;
  message: RichMessage;
  icon?: Component;
  tone: Tone;
  action?: ToastAction;
}

export const useToastStore = defineStore("toast", () => {
  const toasts = shallowRef<readonly Toast[]>([]);
  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  let nextId = 1;

  function show({ message, icon, tone = "neutral", duration = TOAST_DURATION, action, replaces }: ToastOptions) {
    const toast: Toast = { id: nextId++, message, icon: icon === undefined ? undefined : markRaw(icon), tone, action, replaces };
    const others = toasts.value.filter(
      (candidate) =>
        (richMessageText(candidate.message) !== richMessageText(message) || candidate.tone !== tone) &&
        (replaces === undefined || candidate.replaces !== replaces),
    );
    const kept = others.slice(Math.max(0, others.length - MAX_TOASTS + 1));
    toasts.value.filter((candidate) => !kept.includes(candidate)).forEach((candidate) => stopTimer(candidate.id));
    toasts.value = [...kept, toast];
    timers.set(
      toast.id,
      setTimeout(() => dismiss(toast.id), duration),
    );
    return toast.id;
  }

  function showError(message: RichMessage) {
    return show({ message, icon: IconCircleAlert, tone: "danger" });
  }

  function runAction(id: number) {
    const action = toasts.value.find((toast) => toast.id === id)?.action;
    dismiss(id);
    action?.run();
  }

  function dismiss(id: number) {
    stopTimer(id);
    toasts.value = toasts.value.filter((toast) => toast.id !== id);
  }

  function stopTimer(id: number) {
    clearTimeout(timers.get(id));
    timers.delete(id);
  }

  return { toasts, show, showError, runAction, dismiss };
});
