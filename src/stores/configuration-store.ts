import { defineStore } from "pinia";

import {
  isChoiceElement,
  isNamedElement,
  isNameOptional,
  optionKeyProblem,
  type DisplayElement,
  type ElementPatch,
  type NamedElement,
  type ShapeDisplay,
} from "@/model/elements";
import type { Display } from "@/script";
import type { Rect } from "@/model/layout";
import type { PageSize } from "@/model/sheet";
import { variableNameProblem, type VariableNameProblem } from "@/script";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export const useConfigurationStore = defineStore("configuration", () => {
  const sheetStore = useSheetStore();
  const script = useScriptStore();
  const history = useHistoryStore();

  function updateElement(elementId: string, patch: ElementPatch) {
    sheetStore.updateElement(elementId, patch);
    history.commit(`element:${elementId}:${Object.keys(patch).join()}`);
  }

  function setArgument(elementId: string, parameter: string, source: string) {
    const element = sheetStore.findElement(elementId);
    if (element?.type !== "button") {
      return;
    }
    sheetStore.updateElement(elementId, { arguments: { ...element.arguments, [parameter]: source } });
    history.commit(`argument:${elementId}:${parameter}`);
  }

  function setFunction(elementId: string, name: string) {
    const element = sheetStore.findElement(elementId);
    if (element?.type !== "button" || element.function === name) {
      return;
    }
    const params = sheetStore.findFunction(name)?.params ?? [];
    const kept = Object.fromEntries(Object.entries(element.arguments).filter(([parameter]) => params.some((param) => param.name === parameter)));
    sheetStore.updateElement(elementId, { function: name, arguments: kept });
    history.commit();
  }

  function setDisplay(element: DisplayElement, display: Display) {
    if (element.type === "shape") {
      sheetStore.setShapeDisplay(element.id, display as ShapeDisplay);
    } else {
      sheetStore.updateElement(element.id, { display } as ElementPatch);
    }
    history.commit(`element:${element.id}:display`);
  }

  function resizeElement(elementId: string, rect: Rect) {
    sheetStore.resizeElement(elementId, rect);
    history.commit(`resize:${elementId}`);
  }

  function nameProblem(element: NamedElement, name: string): VariableNameProblem | undefined {
    return variableNameProblem(name, (taken) => script.isNameTakenByOthers(taken, element.id), isNameOptional(element));
  }

  function renameVariable(elementId: string, name: string) {
    const element = sheetStore.findElement(elementId);
    if (element === undefined || !isNamedElement(element) || element.name === name || nameProblem(element, name) !== undefined) {
      return;
    }
    const previous = element.name;
    const renamesVariable = previous !== "" && name !== "";
    const updateReferences = renamesVariable && script.isUniquelyDefined(previous);
    sheetStore.updateElement(elementId, { name });
    if (updateReferences) {
      sheetStore.renameReferences({ kind: "variable", from: previous, to: name });
    }
    history.commit(undefined, renamesVariable ? { renames: [{ subject: "variables", from: previous, to: name }] } : undefined);
  }

  function addOption(elementId: string, label: string) {
    sheetStore.addOption(elementId, label);
    history.commit();
  }

  function removeOption(elementId: string, optionId: string) {
    sheetStore.removeOption(elementId, optionId);
    history.commit();
  }

  function moveOption(elementId: string, optionId: string, index: number) {
    sheetStore.moveOption(elementId, optionId, index);
    history.commit();
  }

  function setOptionLabel(elementId: string, optionId: string, label: string) {
    sheetStore.setOptionLabel(elementId, optionId, label);
    history.commit(`option-label:${optionId}`);
  }

  function renameOptionKey(elementId: string, optionId: string, key: string) {
    const element = sheetStore.findElement(elementId);
    if (element === undefined || !isChoiceElement(element)) {
      return;
    }
    const option = element.options.find((candidate) => candidate.id === optionId);
    if (option === undefined || option.key === key || optionKeyProblem(element.options, optionId, key) !== undefined) {
      return;
    }
    const previous = option.key;
    const updateReferences = element.name !== "" && script.isUniquelyDefined(element.name);
    sheetStore.setOptionKey(elementId, optionId, key);
    if (updateReferences) {
      sheetStore.renameReferences({ kind: "choice-key", variable: element.name, from: previous, to: key });
    }
    history.commit();
  }

  function setPageSize(size: PageSize) {
    sheetStore.setPageSize(size);
    history.commit("page-size");
  }

  function setCellSize(cellSize: number) {
    sheetStore.setCellSize(cellSize);
    history.commit("cell-size");
  }

  function addPage() {
    sheetStore.addPage();
    history.commit();
  }

  function renamePage(pageId: string, name: string) {
    sheetStore.renamePage(pageId, name);
    history.commit(`page-name:${pageId}`);
  }

  function setPageNameVisible(pageId: string, visible: boolean) {
    sheetStore.setPageNameVisible(pageId, visible);
    history.commit();
  }

  function movePage(pageId: string, index: number) {
    sheetStore.movePage(pageId, index);
    history.commit(undefined, { moves: [{ subject: "pages", key: pageId }] });
  }

  function removePage(pageId: string) {
    sheetStore.removePage(pageId);
    history.commit();
  }

  return {
    updateElement,
    setArgument,
    setFunction,
    setDisplay,
    resizeElement,
    nameProblem,
    renameVariable,
    addOption,
    removeOption,
    moveOption,
    setOptionLabel,
    renameOptionKey,
    setPageSize,
    setCellSize,
    addPage,
    renamePage,
    setPageNameVisible,
    movePage,
    removePage,
  };
});
