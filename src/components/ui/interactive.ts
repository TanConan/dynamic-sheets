export const INTERACTIVE_CONTROLS = "input, select, textarea, button, a[href], [contenteditable]";

export function isOnInteractiveControl(target: EventTarget | null) {
  return target instanceof Element && target.closest(`${INTERACTIVE_CONTROLS}, [data-control]`) !== null;
}

export function preventLabelActivation(event: MouseEvent) {
  if (!isOnInteractiveControl(event.target)) {
    event.preventDefault();
  }
}

const TEXT_ENTRY_CONTROLS =
  "textarea, [contenteditable], input:not([type='checkbox'], [type='radio'], [type='range'], [type='color'], [type='button'], [type='submit'], [type='reset'], [type='file'])";

export function ignoresEditorShortcuts(target: EventTarget | null) {
  return target instanceof Element && target.closest(`${TEXT_ENTRY_CONTROLS}, [popover]`) !== null;
}
