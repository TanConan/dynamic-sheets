import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_TOASTS, TOAST_DURATION, useToastStore } from "@/stores/toast-store";

describe("toast store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a toast and hides it after a while", () => {
    const toasts = useToastStore();
    toasts.show({ message: "Copied" });
    expect(toasts.toasts).toMatchObject([{ message: "Copied", tone: "neutral", icon: undefined }]);
    vi.advanceTimersByTime(TOAST_DURATION);
    expect(toasts.toasts).toEqual([]);
  });

  it("shows errors with the danger tone and an icon", () => {
    const toasts = useToastStore();
    toasts.showError("Failed");
    expect(toasts.toasts[0]?.tone).toBe("danger");
    expect(toasts.toasts[0]?.icon).toBeDefined();
  });

  it("dismisses a toast right away", () => {
    const toasts = useToastStore();
    const id = toasts.show({ message: "Copied" });
    toasts.dismiss(id);
    expect(toasts.toasts).toEqual([]);
  });

  it("replaces a repeated message and restarts its time", () => {
    const toasts = useToastStore();
    toasts.showError("Failed");
    vi.advanceTimersByTime(TOAST_DURATION - 1);
    toasts.showError("Failed");
    vi.advanceTimersByTime(1);
    expect(toasts.toasts.map((toast) => toast.message)).toEqual(["Failed"]);
    vi.advanceTimersByTime(TOAST_DURATION);
    expect(toasts.toasts).toEqual([]);
  });

  it("keeps only the newest toasts", () => {
    const toasts = useToastStore();
    for (let index = 1; index <= MAX_TOASTS + 2; index++) {
      toasts.show({ message: `Toast ${index}` });
    }
    expect(toasts.toasts.map((toast) => toast.message)).toEqual(["Toast 3", "Toast 4", "Toast 5"]);
  });
});
