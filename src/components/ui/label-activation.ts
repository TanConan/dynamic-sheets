const INTERACTIVE = "input, select, textarea, button, a[href], [contenteditable]";

export function preventLabelActivation(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest(INTERACTIVE) === null) {
    event.preventDefault();
  }
}
