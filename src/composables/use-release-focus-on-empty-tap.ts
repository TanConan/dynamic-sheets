import { INTERACTIVE_CONTROLS } from "@/components/ui/interactive";
import { useTap } from "@/composables/use-tap";

const KEEPS_FOCUS = `${INTERACTIVE_CONTROLS}, label, summary, [tabindex]:not([tabindex='-1']), [role='listbox']`;

export function useReleaseFocusOnEmptyTap() {
  useTap(
    document,
    (event) => {
      const onFocusable = event.target instanceof Element && event.target.closest(KEEPS_FOCUS) !== null;
      const focused = document.activeElement;
      if (!onFocusable && focused instanceof HTMLElement && focused !== document.body) {
        focused.blur();
      }
    },
    { touchOnly: true },
  );
}
