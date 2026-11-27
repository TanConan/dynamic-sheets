export function useCenteredPicker() {
  let centered = false;

  function centerSelectedOptionOnOpen(event: FocusEvent) {
    const { target } = event;
    if (target instanceof HTMLOptionElement && !centered) {
      centered = true;
      target.scrollIntoView({ block: "center", container: "nearest" } as ScrollIntoViewOptions);
    }
  }

  function resetWhenFocusLeaves(event: FocusEvent) {
    const select = event.currentTarget;
    const stillInPicker = select instanceof HTMLSelectElement && event.relatedTarget instanceof HTMLOptionElement && select.contains(event.relatedTarget);
    if (!stillInPicker) {
      centered = false;
    }
  }

  return { centerSelectedOptionOnOpen, resetWhenFocusLeaves };
}
