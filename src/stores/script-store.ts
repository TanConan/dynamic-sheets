import { defineStore } from "pinia";
import { computed } from "vue";

import type { ElementOfType, SheetElement } from "@/model/elements";
import type { Sheet } from "@/model/sheet";
import {
  declarationChoiceKeys,
  evaluateVariables,
  parseExpressionField,
  parseTemplate,
  renderTemplate,
  scriptErrorKey,
  templateDeclarations,
  type RenderedPart,
  type Result,
  type ScriptError,
  type Span,
  type Template,
  type Value,
  type VariableDefinition,
} from "@/script";
import {
  combineNumberFields,
  evaluateNumberFields,
  NO_SEGMENTS,
  numberFieldErrors,
  type NumberFieldExpressions,
  type NumberFieldResults,
  type NumberSettings,
} from "@/script/number-range";
import { useSheetStore } from "@/stores/sheet-store";

export type VariableOrigin = { kind: "element"; elementId: string } | { kind: "declaration"; elementId: string; span: Span; valueSpan: Span };

export interface ElementFieldErrors {
  content: ScriptError[];
  optionLabels: ScriptError[][];
  min: ScriptError[];
  max: ScriptError[];
  step: ScriptError[];
  segments: ScriptError[];
}

interface ParsedElement {
  element: SheetElement;
  content?: Template;
  optionLabels?: Template[];
  numberFields?: NumberFieldExpressions;
}

type Values = Sheet["values"];

export const useScriptStore = defineStore("script", () => {
  const sheetStore = useSheetStore();

  const parsedElements = computed(() => sheetStore.elements.map((element) => parseElement(element, sheetStore.values)));

  const definitions = computed(() => parsedElements.value.flatMap((parsed) => definitionsOf(parsed, sheetStore.values)));

  const evaluation = computed(() => evaluateVariables(definitions.value));

  const declaredChoiceKeys = computed(() => {
    const keys = new Map<string, string[]>();
    for (const { content } of parsedElements.value) {
      for (const declaration of content === undefined ? [] : templateDeclarations(content)) {
        const choiceKeys = declarationChoiceKeys(declaration, evaluation.value);
        if (choiceKeys !== undefined) {
          keys.set(declaration.name, choiceKeys);
        }
      }
    }
    return keys;
  });

  const variables = computed(() => [...evaluation.value.variables.values()]);

  const renderedContent = computed(() => {
    const rendered = new Map<string, RenderedPart[]>();
    for (const { element, content } of parsedElements.value) {
      if (content !== undefined) {
        rendered.set(element.id, renderTemplate(content, evaluation.value));
      }
    }
    return rendered;
  });

  const renderedOptionLabels = computed(() => {
    const rendered = new Map<string, RenderedPart[][]>();
    for (const { element, optionLabels } of parsedElements.value) {
      if (optionLabels !== undefined) {
        rendered.set(
          element.id,
          optionLabels.map((label) => renderTemplate(label, evaluation.value)),
        );
      }
    }
    return rendered;
  });

  const numberFields = computed(() => {
    const fields = new Map<string, NumberFieldResults>();
    for (const parsed of parsedElements.value) {
      if (parsed.numberFields !== undefined) {
        fields.set(parsed.element.id, evaluateNumberFields(parsed.numberFields, evaluation.value));
      }
    }
    return fields;
  });

  const numberSettings = computed(() => new Map([...numberFields.value].map(([elementId, fields]) => [elementId, combineNumberFields(fields)])));

  const inputValues = computed(() => {
    const inputs = new Map<string, Value>();
    for (const { element } of parsedElements.value) {
      const value = inputValueOf(element, sheetStore.values, numberFields.value.get(element.id)?.min);
      if (value !== undefined) {
        inputs.set(element.id, value);
      }
    }
    return inputs;
  });

  const elementErrors = computed(() => {
    const errors = new Map<string, Map<string, ScriptError>>();
    const add = (elementId: string, error: ScriptError) => {
      const elementErrorMap = errors.get(elementId) ?? new Map<string, ScriptError>();
      elementErrorMap.set(scriptErrorKey(error), error);
      errors.set(elementId, elementErrorMap);
    };

    for (const [elementId, parts] of renderedContent.value) {
      partErrors(parts).forEach((error) => add(elementId, error));
    }
    for (const [elementId, labels] of renderedOptionLabels.value) {
      partErrors(labels.flat()).forEach((error) => add(elementId, error));
    }
    for (const [elementId, fields] of numberFields.value) {
      Object.values(numberFieldErrors(fields))
        .flat()
        .forEach((error) => add(elementId, error));
    }
    for (const variable of variables.value) {
      if (!variable.result.ok) {
        const { error } = variable.result;
        variable.definitions.forEach((definition) => add(definition.origin.elementId, error));
      }
    }

    return new Map([...errors].map(([elementId, elementErrorMap]) => [elementId, [...elementErrorMap.values()]]));
  });

  function choiceKeysOf(name: string): readonly string[] {
    return declaredChoiceKeys.value.get(name) ?? [];
  }

  function contentOf(elementId: string): RenderedPart[] {
    return renderedContent.value.get(elementId) ?? [];
  }

  function optionLabelsOf(elementId: string): RenderedPart[][] {
    return renderedOptionLabels.value.get(elementId) ?? [];
  }

  function numberSettingsOf(elementId: string): Result<NumberSettings> | undefined {
    return numberSettings.value.get(elementId);
  }

  function valueOf(elementId: string): Value | undefined {
    return inputValues.value.get(elementId);
  }

  function errorsOf(elementId: string): ScriptError[] {
    return elementErrors.value.get(elementId) ?? [];
  }

  function definitionsNamed(name: string) {
    return evaluation.value.variables.get(name)?.definitions ?? [];
  }

  function isNameTakenByOthers(name: string, elementId: string) {
    return definitionsNamed(name).some(({ origin }) => origin.kind !== "element" || origin.elementId !== elementId);
  }

  function isUniquelyDefined(name: string) {
    return definitionsNamed(name).length === 1;
  }

  function fieldErrorsOf(elementId: string): ElementFieldErrors {
    const fields = numberFields.value.get(elementId);
    return {
      content: partErrors(contentOf(elementId)),
      optionLabels: optionLabelsOf(elementId).map(partErrors),
      ...(fields === undefined ? { min: [], max: [], step: [], segments: [] } : numberFieldErrors(fields)),
    };
  }

  return {
    evaluation,
    variables,
    renderedContent,
    renderedOptionLabels,
    numberSettings,
    inputValues,
    elementErrors,
    contentOf,
    choiceKeysOf,
    optionLabelsOf,
    numberSettingsOf,
    valueOf,
    errorsOf,
    fieldErrorsOf,
    isNameTakenByOthers,
    isUniquelyDefined,
  };
});

function parseElement(element: SheetElement, values: Values): ParsedElement {
  switch (element.type) {
    case "text":
    case "label":
      return { element, content: parseTemplate(element.content, { allowDeclarations: false }) };
    case "textarea":
      return { element, content: parseTemplate(storedString(values, element.id) ?? "", { allowDeclarations: true }) };
    case "number":
      return {
        element,
        numberFields: {
          min: parseExpressionField(element.min),
          max: parseExpressionField(element.max),
          step: parseExpressionField(element.step),
          segments: parseExpressionField(element.display === "progress" ? element.segments : String(NO_SEGMENTS)),
        },
      };
    case "choice":
      return { element, optionLabels: element.options.map((option) => parseTemplate(option.label, { allowDeclarations: false })) };
    case "checkbox":
      return { element };
  }
}

function definitionsOf({ element, content, numberFields: fields }: ParsedElement, values: Values): VariableDefinition<VariableOrigin>[] {
  const origin: VariableOrigin = { kind: "element", elementId: element.id };

  switch (element.type) {
    case "text":
    case "label":
      return [];
    case "textarea": {
      if (content === undefined) {
        return [];
      }
      const declarations = templateDeclarations(content).map((declaration): VariableDefinition<VariableOrigin> => ({
        name: declaration.name,
        source: { kind: "expression", expression: declaration.expression },
        origin: { kind: "declaration", elementId: element.id, span: declaration.nameSpan, valueSpan: declaration.expression.span },
      }));
      return element.name === "" ? declarations : [{ name: element.name, source: { kind: "template", template: content }, origin }, ...declarations];
    }
    case "number": {
      const stored = storedNumber(values, element.id);
      if (stored !== undefined) {
        return [{ name: element.name, source: { kind: "value", value: stored }, origin }];
      }
      return [
        {
          name: element.name,
          source: fields?.min.ok ? { kind: "expression", expression: fields.min.value } : { kind: "value", value: 0 },
          origin,
        },
      ];
    }
    case "checkbox":
      return [{ name: element.name, source: { kind: "value", value: storedBoolean(values, element.id) ?? false }, origin }];
    case "choice":
      return [{ name: element.name, source: { kind: "value", value: selectedKey(element, values) }, origin }];
  }
}

function inputValueOf(element: SheetElement, values: Values, min: Result<number> | undefined): Value | undefined {
  switch (element.type) {
    case "text":
    case "label":
      return undefined;
    case "textarea":
      return storedString(values, element.id) ?? "";
    case "number":
      return storedNumber(values, element.id) ?? (min?.ok ? min.value : 0);
    case "checkbox":
      return storedBoolean(values, element.id) ?? false;
    case "choice":
      return selectedKey(element, values);
  }
}

function selectedKey(element: ElementOfType<"choice">, values: Values) {
  const stored = storedString(values, element.id);
  const isOption = element.options.some((option) => option.key === stored);
  return isOption && stored !== undefined ? stored : (element.options[0]?.key ?? "");
}

function storedString(values: Values, elementId: string) {
  const value = values[elementId];
  return typeof value === "string" ? value : undefined;
}

function storedNumber(values: Values, elementId: string) {
  const value = values[elementId];
  return typeof value === "number" ? value : undefined;
}

function storedBoolean(values: Values, elementId: string) {
  const value = values[elementId];
  return typeof value === "boolean" ? value : undefined;
}

function partErrors(parts: readonly RenderedPart[]) {
  return parts.flatMap((part) => (part.kind === "error" ? [part.error] : part.kind === "value" ? (part.errors ?? []) : []));
}
