import { pageCellAt, visiblePageAreas } from "@/components/sheet/sheet-dom";
import { copiedElements, parseElements, serializeElements } from "@/model/clipboard";
import type { Position } from "@/model/layout";
import { RESOURCE_KINDS } from "@/model/resource-kinds";
import { resourceFiles } from "@/model/resources";
import type { ImageInsertSource } from "@/model/sheet-images";
import { useDesignStore, type PageArea, type PasteTarget } from "@/stores/design-store";
import { useFileStore } from "@/stores/file-store";
import { useImageStore } from "@/stores/image-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export function useElementClipboard() {
  const design = useDesignStore();
  const sheetStore = useSheetStore();
  const script = useScriptStore();
  const files = useFileStore();
  const images = useImageStore();

  async function copySelection() {
    const elements = design.selectedElements;
    if (elements.length === 0) {
      return false;
    }
    const resources = script.referencedResources(design.selectedIds);
    const text = files
      .exportFiles(resourceFiles(resources, RESOURCE_KINDS))
      .then((embedded) => serializeElements(copiedElements(elements, sheetStore.values, sheetStore.groups, resources, embedded)));
    try {
      await writeClipboardText(text);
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
    void files.importFiles(copied.files).then(() => design.paste(copied, target));
    return true;
  }

  function pasteImages(sources: readonly ImageInsertSource[], target: PasteTarget = viewTarget()) {
    const cell = target.kind === "cell" ? target : firstVisibleCell(target.areas);
    if (cell !== undefined) {
      images.insertImages(sources, { kind: "sheet", pageId: cell.pageId, position: cell.position }, "sheet");
    }
  }

  function firstVisibleCell(areas: readonly PageArea[]) {
    const [first] = areas;
    const page = sheetStore.pages[0];
    if (first !== undefined) {
      return { pageId: first.pageId, position: { x: first.area.x, y: first.area.y } };
    }
    return page === undefined ? undefined : { pageId: page.id, position: { x: 0, y: 0 } };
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

  return { copySelection, cutSelection, pasteText, pasteImages, pasteFromClipboard, targetAt };
}

async function writeClipboardText(text: Promise<string>) {
  if (typeof ClipboardItem === "undefined") {
    await navigator.clipboard.writeText(await text);
    return;
  }
  await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((content) => new Blob([content], { type: "text/plain" })) })]);
}
