import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { moveItem } from "@/model/reorder";
import { uniqueName } from "@/model/names";
import { functionNameProblemOf, NEW_FUNCTION_NAME, type FunctionNameProblem, type SheetFunction } from "@/model/sheet-functions";
import { FUNCTION_TAB, functionNameProblem, parseFunctionBody, type ScriptError } from "@/script";
import { useEditedResource } from "@/stores/edited-resource";
import { useHistoryStore } from "@/stores/history-store";
import { useScriptStore } from "@/stores/script-store";
import { useSheetStore, type ParameterChanges } from "@/stores/sheet-store";

export const NEW_PARAMETER_NAME = "parameter";

export interface ParameterDraft {
  id: string;
  name: string;
  ref: boolean;
  original?: number;
}

export type ParameterProblem = "required" | "duplicate" | "reserved" | ScriptError;

export interface CaretRequest {
  caret: number;
}

export const useFunctionStore = defineStore("function", () => {
  const sheetStore = useSheetStore();
  const script = useScriptStore();
  const history = useHistoryStore();

  const isEditing = ref(false);
  const editedName = ref<string | null>(null);
  const name = ref("");
  const description = ref("");
  const params = ref<ParameterDraft[]>([]);
  const body = ref("");
  const caretRequest = ref<CaretRequest | null>(null);

  const { confirmingRemoval, isAdding, editedUses, usesOf, commitUpdate, remove, confirmRemove, cancelRemove, move } = useEditedResource({
    subject: "functions",
    referenceTab: FUNCTION_TAB,
    editedKey: editedName,
    isEditing,
    removeFromSheet: sheetStore.removeFunction,
    moveInSheet: sheetStore.moveFunction,
    close: () => {
      isEditing.value = false;
    },
  });

  const nameProblem = computed((): FunctionNameProblem | undefined =>
    isEditing.value ? functionNameProblemOf(sheetStore.functions, name.value, editedName.value ?? undefined) : undefined,
  );

  const parameterProblems = computed(() => {
    const problems = new Map<string, ParameterProblem>();
    params.value.forEach((param, index) => {
      const problem = parameterProblemOf(param, index);
      if (problem !== undefined) {
        problems.set(param.id, problem);
      }
    });
    return problems;
  });

  const parsedBody = computed(() => parseFunctionBody(body.value));

  const errors = computed(() => {
    if (!isEditing.value) {
      return [];
    }
    const draft = {
      name: name.value,
      params: params.value.map(({ name: paramName, ref: isRef }) => ({ name: paramName, ref: isRef })),
      body: parsedBody.value,
    };
    return script.checkFunctionDraft(draft, editedName.value ?? undefined).filter((error) => error.span !== undefined || error.code === "recursion");
  });

  const canSave = computed(() => nameProblem.value === undefined && parameterProblems.value.size === 0);

  function parameterProblemOf(param: ParameterDraft, index: number): ParameterProblem | undefined {
    if (param.name === "") {
      return "required";
    }
    const problem = functionNameProblem(param.name);
    if (problem !== undefined) {
      return problem;
    }
    return params.value.findIndex((other) => other.name === param.name) < index ? "duplicate" : undefined;
  }

  function open(sheetFunction: SheetFunction | undefined, nextName: string) {
    isEditing.value = true;
    editedName.value = sheetFunction?.name ?? null;
    name.value = nextName;
    description.value = sheetFunction?.description ?? "";
    params.value = (sheetFunction?.params ?? []).map((param, index) => ({ id: crypto.randomUUID(), name: param.name, ref: param.ref, original: index }));
    body.value = sheetFunction?.body ?? "";
    caretRequest.value = null;
    confirmingRemoval.value = false;
  }

  function edit(functionName: string, caret?: number) {
    const sheetFunction = sheetStore.findFunction(functionName);
    if (sheetFunction === undefined) {
      return;
    }
    open(sheetFunction, sheetFunction.name);
    caretRequest.value = caret === undefined ? null : { caret };
  }

  function add(functionName?: string) {
    open(
      undefined,
      functionName ??
        uniqueName(
          NEW_FUNCTION_NAME,
          sheetStore.functions.map((sheetFunction) => sheetFunction.name),
        ),
    );
  }

  function cancel() {
    isEditing.value = false;
    confirmingRemoval.value = false;
  }

  function addParameter() {
    const parameterName = uniqueName(
      NEW_PARAMETER_NAME,
      params.value.map((param) => param.name),
    );
    params.value.push({ id: crypto.randomUUID(), name: parameterName, ref: false });
  }

  function removeParameter(id: string) {
    params.value = params.value.filter((param) => param.id !== id);
  }

  function moveParameter(id: string, index: number) {
    const param = params.value.find((candidate) => candidate.id === id);
    if (param !== undefined) {
      moveItem(params.value, param, index);
    }
  }

  function setParameterName(id: string, value: string) {
    const param = params.value.find((candidate) => candidate.id === id);
    if (param !== undefined) {
      param.name = value;
    }
  }

  function setParameterRef(id: string, value: boolean) {
    const param = params.value.find((candidate) => candidate.id === id);
    if (param !== undefined) {
      param.ref = value;
    }
  }

  function save() {
    if (!isEditing.value || !canSave.value) {
      return;
    }
    const next: SheetFunction = {
      name: name.value,
      description: description.value.trim(),
      params: params.value.map((param) => ({ name: param.name, ref: param.ref })),
      body: body.value,
    };
    const current = editedName.value;
    if (current === null) {
      sheetStore.addFunction(next);
      history.commit();
    } else {
      sheetStore.updateFunction(current, next, parameterChanges(current));
      commitUpdate(current, next.name);
    }
    isEditing.value = false;
  }

  function parameterChanges(current: string): ParameterChanges {
    const previous = sheetStore.findFunction(current)?.params ?? [];
    const survivors = params.value.filter((param): param is ParameterDraft & { original: number } => param.original !== undefined);
    const renames = new Map(
      survivors.flatMap((param) => {
        const before = previous[param.original]?.name;
        return before === undefined || before === param.name ? [] : [[before, param.name] as const];
      }),
    );
    const order = survivors.map((param) => param.original);
    const unchangedOrder = order.length === previous.length && order.every((original, index) => original === index);
    return { renames, kept: new Set(survivors.map((param) => param.name)), ...(unchangedOrder ? {} : { order }) };
  }

  return {
    isEditing,
    editedName,
    name,
    description,
    params,
    body,
    caretRequest,
    nameProblem,
    parameterProblems,
    errors,
    canSave,
    confirmingRemoval,
    isAdding,
    editedUses,
    usesOf,
    edit,
    add,
    cancel,
    save,
    remove,
    confirmRemove,
    cancelRemove,
    move,
    addParameter,
    removeParameter,
    moveParameter,
    setParameterName,
    setParameterRef,
  };
});
