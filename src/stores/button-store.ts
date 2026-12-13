import { defineStore } from "pinia";
import { ref } from "vue";

import { i18n } from "@/i18n";
import { isBlankMessage } from "@/i18n/rich-message";
import { richTextOf, type StringPart } from "@/script";
import { useDialogStore } from "@/stores/dialog-store";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";
import { useToastStore } from "@/stores/toast-store";

export interface Shake {
  elementId: string;
  count: number;
}

export const useButtonStore = defineStore("button", () => {
  const sheetStore = useSheetStore();
  const script = useScriptStore();
  const history = useHistoryStore();
  const dialogs = useDialogStore();
  const toasts = useToastStore();
  const { t } = i18n.global;

  const shake = ref<Shake | null>(null);

  function labelOf(elementId: string): readonly StringPart[] {
    const element = sheetStore.findElement(elementId);
    const label = richTextOf(script.contentOf(elementId));
    return !isBlankMessage(label) || element?.type !== "button" ? label : [element.function];
  }

  function confirmationOf(elementId: string): readonly StringPart[] {
    return richTextOf(script.confirmationOf(elementId));
  }

  function press(elementId: string) {
    if (script.isDisabled(elementId)) {
      return;
    }
    if (!isBlankMessage(confirmationOf(elementId))) {
      dialogs.open({ kind: "button-confirmation", elementId });
      return;
    }
    run(elementId);
  }

  function confirm(elementId: string) {
    dialogs.close();
    run(elementId);
  }

  function run(elementId: string, random?: () => number) {
    const result = script.runButton(elementId, random);
    if (result === undefined) {
      return;
    }
    if (!result.ok) {
      shake.value = { elementId, count: (shake.value?.count ?? 0) + 1 };
      const message = t(`script.errors.${result.error.code}`, result.error.params);
      toasts.showError(t("button.runError", { function: result.functionName, line: result.line, message }));
      return;
    }
    for (const [id, value] of Object.entries(result.values)) {
      if (sheetStore.values[id] !== value) {
        sheetStore.setValue(id, value);
      }
    }
    history.commit(undefined, { action: { label: labelOf(elementId), elementId } });
  }

  return { shake, labelOf, confirmationOf, press, confirm, run };
});
