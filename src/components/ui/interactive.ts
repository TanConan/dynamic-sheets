export const INTERACTIVE_CONTROLS = "input, select, textarea, button, a[href], [contenteditable]";

export function isOnInteractiveControl(target: EventTarget | null) {
  return target instanceof Element && target.closest(INTERACTIVE_CONTROLS) !== null;
}

export function preventLabelActivation(event: MouseEvent) {
  if (!isOnInteractiveControl(event.target)) {
    event.preventDefault();
  }
}
