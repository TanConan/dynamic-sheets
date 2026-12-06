import { pageCellAt, visiblePageAreas } from "@/components/sheet/sheet-dom";
import { copiedElements, parseElements, serializeElements } from "@/model/clipboard";
import type { Position } from "@/model/layout";
import { useDesignStore, type PasteTarget } from "@/stores/design-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export function useElementClipboard() {
  const design = useDesignStore();
  const sheetStore = useSheetStore();
  const script = useScriptStore();

  async function copySelection() {
    const elements = design.selectedElements;
    if (elements.length === 0) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(serializeElements(copiedElements(elements, sheetStore.values, script.referencedResources(design.selectedIds))));
      return true;
    } catch {
      return false;
    }
  }

  async function cutSelection() {
    const elementIds = [...design.selectedIds];
    if (await copySelection()) {
      design.removeElements(elementIds);
    }
  }

  function pasteText(text: string, target: PasteTarget = viewTarget()) {
    const copied = parseElements(text);
    if (copied === undefined) {
      return false;
    }
    design.paste(copied, target);
    return true;
  }

  async function pasteFromClipboard(target?: PasteTarget) {
    try {
      pasteText(await navigator.clipboard.readText(), target);
    } catch {
      return;
    }
  }

  function viewTarget(): PasteTarget {
    return { kind: "view", areas: visiblePageAreas(sheetStore.grid.columns, sheetStore.grid.rows) };
  }

  function targetAt(point: Position): PasteTarget | undefined {
    const cell = pageCellAt(document.elementFromPoint(point.x, point.y), point, sheetStore.grid.columns);
    return cell === undefined ? undefined : { kind: "cell", ...cell };
  }

  return { copySelection, cutSelection, pasteText, pasteFromClipboard, targetAt };
}
