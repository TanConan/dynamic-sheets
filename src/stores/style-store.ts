import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { BASE_STYLE_DEFAULTS } from "@/model/elements";
import { newStyleKey, styleKeyProblem } from "@/model/sheet-styles";
import { parseStyleSource, STYLE_TAB, STYLE_PROPERTIES, type StylePropertyName, type ValueStyle } from "@/script";
import { useEditedResource } from "@/stores/edited-resource";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore } from "@/stores/sheet-store";

export interface StyleCaretRequest {
  caret: number;
}

export const ALL_STYLE_PROPERTIES: ReadonlySet<StylePropertyName> = new Set(
  (Object.keys(STYLE_PROPERTIES) as StylePropertyName[]).filter((name) => STYLE_PROPERTIES[name].places.includes("element")),
);

export const useStyleStore = defineStore("style", () => {
  const sheetStore = useSheetStore();
  const script = useScriptStore();
  const history = useHistoryStore();

  const isEditing = ref(false);
  const editedKey = ref<string | null>(null);
  const key = ref("");
  const style = ref("");
  const caretRequest = ref<StyleCaretRequest | null>(null);

  const { confirmingRemoval, isAdding, editedUses, usesOf, commitUpdate, remove, confirmRemove, cancelRemove, move } = useEditedResource({
    subject: "styles",
    referenceTab: STYLE_TAB,
    editedKey,
    isEditing,
    removeFromSheet: sheetStore.removeStyle,
    moveInSheet: sheetStore.moveStyle,
    close: () => {
      isEditing.value = false;
    },
  });

  const keyProblem = computed(() => (isEditing.value ? styleKeyProblem(sheetStore.styles, key.value, editedKey.value ?? undefined) : undefined));
  const canSave = computed(() => keyProblem.value === undefined);
  const evaluated = computed(() =>
    isEditing.value ? script.evaluateStyleDraft(editedKey.value, key.value || (editedKey.value ?? ""), style.value) : undefined,
  );
  const errors = computed(() => (evaluated.value === undefined || evaluated.value.ok ? [] : [evaluated.value.error]));

  const defaults = computed(() => {
    const base = parseStyleSource(style.value)?.base;
    const named: ValueStyle = base === undefined || base === editedKey.value ? {} : (script.namedStyleOf(base) ?? {});
    return { ...BASE_STYLE_DEFAULTS, ...named };
  });

  function open(styleKey: string | null, nextKey: string, source: string, caret?: number) {
    isEditing.value = true;
    editedKey.value = styleKey;
    key.value = nextKey;
    style.value = source;
    caretRequest.value = caret === undefined ? null : { caret };
    confirmingRemoval.value = false;
  }

  function edit(styleKey: string, caret?: number) {
    const found = sheetStore.findStyle(styleKey);
    if (found !== undefined) {
      open(found.key, found.key, found.style, caret);
    }
  }

  function add(styleKey?: string) {
    open(null, styleKey ?? newStyleKey(sheetStore.styles), "");
  }

  function cancel() {
    isEditing.value = false;
    confirmingRemoval.value = false;
  }

  function save() {
    const current = editedKey.value;
    if (!isEditing.value || !canSave.value) {
      return;
    }
    const next = { key: key.value, style: style.value };
    if (current === null) {
      sheetStore.addStyle(next);
      history.commit();
    } else {
      sheetStore.updateStyle(current, next);
      commitUpdate(current, key.value);
    }
    isEditing.value = false;
  }

  return {
    isEditing,
    editedKey,
    key,
    style,
    caretRequest,
    confirmingRemoval,
    editedUses,
    isAdding,
    keyProblem,
    canSave,
    errors,
    defaults,
    usesOf,
    edit,
    add,
    cancel,
    save,
    remove,
    confirmRemove,
    cancelRemove,
    move,
  };
});
