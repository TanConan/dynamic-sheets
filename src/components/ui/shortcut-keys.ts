export const isApplePlatform = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export const commandKey = isApplePlatform ? "⌘" : "Ctrl+";

export const shiftKey = isApplePlatform ? "⇧" : "Shift+";

export const altKey = isApplePlatform ? "⌥" : "Alt+";

export function hasCommandModifier(event: KeyboardEvent | PointerEvent) {
  return event.ctrlKey || event.metaKey;
}
