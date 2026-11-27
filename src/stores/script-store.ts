import { defineStore } from "pinia";
import { computed } from "vue";

import type { ElementOfType, SheetElement } from "@/model/elements";
import type { Sheet } from "@/model/sheet";
import {
  evaluateExpression,
  evaluateVariables,
  failure,
  parseExpressionField,
  parseTemplate,
  renderTemplate,
  scriptError,
  success,
  templateDeclarations,
  typeOf,
  type Expression,
  type RenderedPart,
  type Result,
  type Scope,
  type ScriptError,
  type Span,
  type Template,
  type Value,
  type VariableDefinition,
} from "@/script";
import { useSheetStore } from "@/stores/sheet-store";

export type VariableOrigin = { kind: "element"; elementId: string } | { kind: "declaration"; elementId: string; span: Span; valueSpan: Span };

export interface NumberRange {
  min: number;
  max: number;
  step: number;
}

interface NumberRangeExpressions {
  min: Result<Expression>;
  max: Result<Expression>;
  step: Result<Expression>;
}

interface ParsedElement {
  element: SheetElement;
  content?: Template;
  optionLabels?: Template[];
  range?: NumberRangeExpressions;
}

type Values = Sheet["values"];

export const useScriptStore = defineStore("script", () => {
  const sheetStore = useSheetStore();

  const parsedElements = computed(() => sheetStore.elements.map((element) => parseElement(element, sheetStore.values)));

  const definitions = computed(() => parsedElements.value.flatMap((parsed) => definitionsOf(parsed, sheetStore.values)));

  const evaluation = computed(() => evaluateVariables(definitions.value));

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

  const numberRanges = computed(() => {
    const ranges = new Map<string, Result<NumberRange>>();
    for (const { element, range } of parsedElements.value) {
      if (range !== undefined) {
        ranges.set(element.id, evaluateRange(range, evaluation.value));
      }
    }
    return ranges;
  });

  const inputValues = computed(() => {
    const inputs = new Map<string, Value>();
    for (const { element } of parsedElements.value) {
      const value = inputValueOf(element, sheetStore.values, numberRanges.value.get(element.id));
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
      elementErrorMap.set(errorKey(error), error);
      errors.set(elementId, elementErrorMap);
    };

    for (const [elementId, parts] of renderedContent.value) {
      partErrors(parts).forEach((error) => add(elementId, error));
    }
    for (const [elementId, labels] of renderedOptionLabels.value) {
      partErrors(labels.flat()).forEach((error) => add(elementId, error));
    }
    for (const [elementId, range] of numberRanges.value) {
      if (!range.ok) {
        add(elementId, range.error);
      }
    }
    for (const variable of variables.value) {
      if (!variable.result.ok) {
        const { error } = variable.result;
        variable.definitions.forEach((definition) => add(definition.origin.elementId, error));
      }
    }

    return new Map([...errors].map(([elementId, elementErrorMap]) => [elementId, [...elementErrorMap.values()]]));
  });

  function contentOf(elementId: string): RenderedPart[] {
    return renderedContent.value.get(elementId) ?? [];
  }

  function optionLabelsOf(elementId: string): RenderedPart[][] {
    return renderedOptionLabels.value.get(elementId) ?? [];
  }

  function rangeOf(elementId: string): Result<NumberRange> | undefined {
    return numberRanges.value.get(elementId);
  }

  function valueOf(elementId: string): Value | undefined {
    return inputValues.value.get(elementId);
  }

  function errorsOf(elementId: string): ScriptError[] {
    return elementErrors.value.get(elementId) ?? [];
  }

  return {
    evaluation,
    variables,
    renderedContent,
    renderedOptionLabels,
    numberRanges,
    inputValues,
    elementErrors,
    contentOf,
    optionLabelsOf,
    rangeOf,
    valueOf,
    errorsOf,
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
      return { element, range: { min: parseExpressionField(element.min), max: parseExpressionField(element.max), step: parseExpressionField(element.step) } };
    case "select":
    case "radio-group":
      return { element, optionLabels: element.options.map((option) => parseTemplate(option.label, { allowDeclarations: false })) };
    case "checkbox":
      return { element };
  }
}

function definitionsOf({ element, content, range }: ParsedElement, values: Values): VariableDefinition<VariableOrigin>[] {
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
          source: range?.min.ok ? { kind: "expression", expression: range.min.value } : { kind: "value", value: 0 },
          origin,
        },
      ];
    }
    case "checkbox":
      return [{ name: element.name, source: { kind: "value", value: storedBoolean(values, element.id) ?? false }, origin }];
    case "select":
    case "radio-group":
      return [{ name: element.name, source: { kind: "value", value: selectedKey(element, values) }, origin }];
  }
}

function inputValueOf(element: SheetElement, values: Values, range: Result<NumberRange> | undefined): Value | undefined {
  switch (element.type) {
    case "text":
    case "label":
      return undefined;
    case "textarea":
      return storedString(values, element.id) ?? "";
    case "number":
      return storedNumber(values, element.id) ?? (range?.ok ? range.value.min : 0);
    case "checkbox":
      return storedBoolean(values, element.id) ?? false;
    case "select":
    case "radio-group":
      return selectedKey(element, values);
  }
}

function selectedKey(element: ElementOfType<"select" | "radio-group">, values: Values) {
  const stored = storedString(values, element.id);
  const isOption = element.options.some((option) => option.key === stored);
  return isOption && stored !== undefined ? stored : (element.options[0]?.key ?? "");
}

function evaluateRange(range: NumberRangeExpressions, scope: Scope): Result<NumberRange> {
  const min = evaluateNumber(range.min, scope);
  if (!min.ok) {
    return min;
  }
  const max = evaluateNumber(range.max, scope);
  if (!max.ok) {
    return max;
  }
  const step = evaluateNumber(range.step, scope);
  if (!step.ok) {
    return step;
  }
  if (max.value < min.value || step.value <= 0) {
    return failure(scriptError("invalidRange", {}));
  }
  return success({ min: min.value, max: max.value, step: step.value });
}

function evaluateNumber(parsed: Result<Expression>, scope: Scope): Result<number> {
  if (!parsed.ok) {
    return parsed;
  }
  const result = evaluateExpression(parsed.value, scope);
  if (!result.ok) {
    return result;
  }
  if (typeof result.value !== "number") {
    return failure(scriptError("expectedNumber", { actual: typeOf(result.value) }, parsed.value.span));
  }
  return success(result.value);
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
  return parts.flatMap((part) => (part.kind === "error" ? [part.error] : []));
}

function errorKey(error: ScriptError) {
  return JSON.stringify([error.code, error.params, error.span?.start, error.span?.end]);
}
