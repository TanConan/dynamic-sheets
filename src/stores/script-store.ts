import { defineStore } from "pinia";
import { computed } from "vue";

import { elementStyleDefaults, optionLabelField, type ElementField, type ElementOfType, type ElementStyleDefaults, type SheetElement } from "@/model/elements";
import { RESOURCE_KINDS } from "@/model/resource-kinds";
import { pickResources, type ResourceContents, type ResourceKind } from "@/model/resources";
import type { Sheet } from "@/model/sheet";
import type { SheetGroup } from "@/model/sheet-groups";
import { iconKeys } from "@/model/sheet-icons";
import type { SheetTable } from "@/model/sheet-tables";
import {
  declarationChoiceKeys,
  evaluateExpression,
  evaluateStyle,
  evaluateVariables,
  expressionOccurrences,
  failure,
  isReferenceColumnType,
  isValidIdentifier,
  parseExpressionField,
  parseTemplate,
  referenceTarget,
  renderTemplate,
  scriptError,
  scriptErrorKey,
  success,
  TABLE_TAB,
  templateDeclarations,
  templateOccurrences,
  typeOf,
  type ControlOptionPlace,
  type Expression,
  type Occurrence,
  type ReferenceTab,
  type ReferenceValue,
  type RenderedPart,
  type Result,
  type Scope,
  type ScriptError,
  type Span,
  type Template,
  type Value,
  type ValueStyle,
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
import { isImageReference } from "@/script/values";
import { useSheetStore } from "@/stores/sheet-store";

export type VariableOrigin = { kind: "element"; elementId: string } | { kind: "declaration"; elementId: string; span: Span; valueSpan: Span };

export interface ElementUse {
  kind: "element";
  target: string;
  elementId: string;
  field: ElementField;
  span: Span;
  expression: string;
  expressionStart: number;
  controlOption?: ControlOptionPlace;
}

export interface TableCellUse {
  kind: "table";
  target: string;
  table: string;
  column: string;
  rows: number[];
}

export interface GroupUse {
  kind: "group";
  target: string;
  groupId: string;
  group: string;
  span: Span;
  expression: string;
  expressionStart: number;
}

export interface MemberUse {
  kind: "member";
  target: string;
  elementId: string;
}

export type Use = ElementUse | TableCellUse | GroupUse | MemberUse;

export const GROUP_TAB = "group";

export type UnknownResourceTab = ReferenceTab | typeof TABLE_TAB;

export interface VariableEntry {
  name: string;
  result: Result<Value>;
  origin: VariableOrigin | undefined;
  uses: Use[];
}

export interface UnknownResourceEntry {
  key: string;
  error: ScriptError;
  uses: Use[];
}

export type ElementStyle = ElementStyleDefaults & { color?: ReferenceValue };

export interface ElementFieldErrors {
  content: ScriptError[];
  optionLabels: ScriptError[][];
  min: ScriptError[];
  max: ScriptError[];
  step: ScriptError[];
  segments: ScriptError[];
  source: ScriptError[];
  style: ScriptError[];
  visibleWhen: ScriptError[];
}

interface ParsedElement {
  element: SheetElement;
  style?: Result<Expression>;
  content?: Template;
  optionLabels?: Template[];
  numberFields?: NumberFieldExpressions;
  source?: Result<Expression>;
  visibleWhen?: Result<Expression>;
}

interface ParsedGroup {
  group: SheetGroup;
  visibleWhen?: Result<Expression>;
}

type Values = Sheet["values"];

const NUMBER_FIELDS = ["min", "max", "step", "segments"] as const;

export const useScriptStore = defineStore("script", () => {
  const sheetStore = useSheetStore();

  const parsedElements = computed(() => sheetStore.elements.map((element) => parseElement(element, sheetStore.values)));

  const definitions = computed(() => parsedElements.value.flatMap((parsed) => definitionsOf(parsed, sheetStore.values)));

  const parsedGroups = computed(() => sheetStore.groups.map(parseGroup));

  const resourceKeys = computed((): Record<ReferenceTab, ReadonlySet<string>> => ({
    color: new Set(sheetStore.colors.map((color) => color.key)),
    icon: new Set(iconKeys(sheetStore.icons)),
    image: new Set(sheetStore.images.map((image) => image.key)),
  }));

  const tablesByKey = computed(() => new Map(sheetStore.tables.map((table) => [table.key, table])));

  const evaluation = computed(() => evaluateVariables(definitions.value, { hasResource, tableOf }));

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

  const uses = computed(() => {
    const pageIndex = new Map(sheetStore.pages.flatMap((page, index) => page.elements.map((element) => [element.id, index] as const)));
    const readingOrder = parsedElements.value.toSorted(
      (a, b) => (pageIndex.get(a.element.id) ?? 0) - (pageIndex.get(b.element.id) ?? 0) || a.element.y - b.element.y || a.element.x - b.element.x,
    );
    const memberUses = readingOrder.flatMap(({ element }): MemberUse[] => {
      const group = element.group === null ? undefined : sheetStore.findGroupById(element.group);
      return group === undefined ? [] : [{ kind: "member", target: referenceTarget(GROUP_TAB, group.key), elementId: element.id }];
    });
    return Map.groupBy(
      [...readingOrder.flatMap(usesIn), ...parsedGroups.value.flatMap(groupUsesIn), ...memberUses, ...sheetStore.tables.flatMap(tableCellUses)],
      (use) => use.target,
    );
  });

  const variableEntries = computed((): VariableEntry[] =>
    variables.value
      .map((variable) => ({ name: variable.name, result: variable.result, origin: variable.definitions[0]?.origin, uses: usesOf(variable.name) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  const unknownVariables = computed(() =>
    unknownEntries(
      (target) => (target.startsWith("#") || evaluation.value.variables.has(target) ? undefined : target),
      (name) => scriptError("unknownVariable", { name }),
    ),
  );

  const unknownResources = computed((): Record<UnknownResourceTab, UnknownResourceEntry[]> => ({
    color: unknownResourcesOf("color"),
    icon: unknownResourcesOf("icon"),
    image: unknownResourcesOf("image"),
    table: unknownResourcesOf(TABLE_TAB),
  }));

  function unknownResourcesOf(tab: UnknownResourceTab) {
    return unknownEntries(
      (target) => {
        const key = referencedKey(tab, target);
        return key === undefined || isKnownResource(tab, key) ? undefined : key;
      },
      (key) => scriptError("unknownResource", { tab, key }),
    );
  }

  function unknownEntries(keyOf: (target: string) => string | undefined, errorOf: (key: string) => ScriptError): UnknownResourceEntry[] {
    return [...uses.value]
      .flatMap(([target, targetUses]) => {
        const key = keyOf(target);
        return key === undefined ? [] : [{ key, error: errorOf(key), uses: targetUses }];
      })
      .sort((a, b) => a.key.localeCompare(b.key));
  }

  const elementStyles = computed(() => {
    const styles = new Map<string, Result<ValueStyle>>();
    for (const { element, style } of parsedElements.value) {
      if (style !== undefined) {
        styles.set(element.id, style.ok ? evaluateStyle(style.value, evaluation.value, "element") : style);
      }
    }
    return styles;
  });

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

  const imageSources = computed(() => {
    const sources = new Map<string, Result<ReferenceValue>>();
    for (const { element, source } of parsedElements.value) {
      if (source !== undefined) {
        sources.set(element.id, evaluateImage(source, evaluation.value));
      }
    }
    return sources;
  });

  const elementConditions = computed(() => {
    const conditions = new Map<string, Result<boolean>>();
    for (const { element, visibleWhen } of parsedElements.value) {
      if (visibleWhen !== undefined) {
        conditions.set(element.id, evaluateCondition(visibleWhen, evaluation.value));
      }
    }
    return conditions;
  });

  const groupConditions = computed(() => {
    const conditions = new Map<string, Result<boolean>>();
    for (const { group, visibleWhen } of parsedGroups.value) {
      if (visibleWhen !== undefined) {
        conditions.set(group.id, evaluateCondition(visibleWhen, evaluation.value));
      }
    }
    return conditions;
  });

  const hiddenIds = computed(
    () =>
      new Set(
        sheetStore.elements
          .filter(
            (element) => isFalse(elementConditions.value.get(element.id)) || (element.group !== null && isFalse(groupConditions.value.get(element.group))),
          )
          .map((element) => element.id),
      ),
  );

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
    for (const [elementId, result] of [...elementStyles.value, ...imageSources.value, ...elementConditions.value]) {
      if (!result.ok) {
        add(elementId, result.error);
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

  const groupErrors = computed(
    () => new Map([...groupConditions.value].flatMap(([groupId, result]): [string, ScriptError[]][] => (result.ok ? [] : [[groupId, [result.error]]]))),
  );

  function hasResource(tab: ReferenceTab, key: string) {
    return resourceKeys.value[tab].has(key);
  }

  function tableOf(key: string): SheetTable | undefined {
    return tablesByKey.value.get(key);
  }

  function isKnownResource(tab: UnknownResourceTab, key: string) {
    return tab === TABLE_TAB ? tablesByKey.value.has(key) : hasResource(tab, key);
  }

  function elementStyleOf(element: SheetElement): ElementStyle {
    const style = elementStyles.value.get(element.id);
    return { ...elementStyleDefaults(element.type), ...(style?.ok ? style.value : {}) };
  }

  function referencedKeys(tab: string, elementIds: readonly string[]): string[] {
    const ids = new Set(elementIds);
    const elements = parsedElements.value.filter((parsed) => ids.has(parsed.element.id));
    const groupIds = new Set(elements.map((parsed) => parsed.element.group));
    const groups = parsedGroups.value.filter((parsed) => groupIds.has(parsed.group.id));
    const keys = [...elements.flatMap(usesIn), ...groups.flatMap(groupUsesIn)].flatMap((use) => referencedKey(tab, use.target) ?? []);
    return [...new Set(keys)];
  }

  function referencedResources(elementIds: readonly string[]): ResourceContents {
    const direct = pickedResources((kind) => referencedKeys(kind.referenceTab, elementIds));
    const indirect = RESOURCE_KINDS.flatMap((kind) => Object.values(direct.get(kind) ?? {}).flatMap((content) => kind.referencesOf?.(content) ?? []));
    const resources = pickedResources((kind) => [
      ...referencedKeys(kind.referenceTab, elementIds),
      ...indirect.filter((reference) => reference.referenceTab === kind.referenceTab).map((reference) => reference.key),
    ]);
    return Object.fromEntries([...resources].map(([kind, picked]) => [kind.tab, picked]));
  }

  function pickedResources(keysOf: (kind: ResourceKind) => string[]) {
    return new Map(
      RESOURCE_KINDS.flatMap((kind) => {
        const resources = pickResources(kind.resourcesOf(sheetStore.sheet), keysOf(kind));
        return Object.keys(resources).length === 0 ? [] : [[kind, resources] as const];
      }),
    );
  }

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

  function imageOf(elementId: string): Result<ReferenceValue> | undefined {
    return imageSources.value.get(elementId);
  }

  function valueOf(elementId: string): Value | undefined {
    return inputValues.value.get(elementId);
  }

  function errorsOf(elementId: string): ScriptError[] {
    return elementErrors.value.get(elementId) ?? [];
  }

  function groupErrorsOf(groupId: string): ScriptError[] {
    return groupErrors.value.get(groupId) ?? [];
  }

  function conditionErrorsOf(source: string): ScriptError[] {
    if (source.trim() === "") {
      return [];
    }
    const result = evaluateCondition(parseExpressionField(source), evaluation.value);
    return result.ok ? [] : [result.error];
  }

  function isHidden(elementId: string) {
    return hiddenIds.value.has(elementId);
  }

  function usesOf(target: string): Use[] {
    return uses.value.get(target) ?? [];
  }

  function definitionsNamed(name: string) {
    return evaluation.value.variables.get(name)?.definitions ?? [];
  }

  function isNameTakenByOthers(name: string, elementId: string) {
    return definitionsNamed(name).some(({ origin }) => origin.kind !== "element" || origin.elementId !== elementId);
  }

  function isDeclared(name: string) {
    return definitionsNamed(name).length > 0;
  }

  function isUniquelyDefined(name: string) {
    return definitionsNamed(name).length === 1;
  }

  function fieldErrorsOf(elementId: string): ElementFieldErrors {
    const fields = numberFields.value.get(elementId);
    const style = elementStyles.value.get(elementId);
    const source = imageSources.value.get(elementId);
    const visibleWhen = elementConditions.value.get(elementId);
    return {
      content: partErrors(contentOf(elementId)),
      optionLabels: optionLabelsOf(elementId).map(partErrors),
      ...(fields === undefined ? { min: [], max: [], step: [], segments: [] } : numberFieldErrors(fields)),
      source: source === undefined || source.ok ? [] : [source.error],
      style: style === undefined || style.ok ? [] : [style.error],
      visibleWhen: visibleWhen === undefined || visibleWhen.ok ? [] : [visibleWhen.error],
    };
  }

  function errorFieldsOf(elementId: string): ReadonlyMap<string, ElementField> {
    const { content, optionLabels, ...expressionFields } = fieldErrorsOf(elementId);
    const element = sheetStore.findElement(elementId);
    const options = element?.type === "choice" ? element.options : [];
    const fields: [ElementField, readonly ScriptError[]][] = [
      ["content", content],
      ...options.map((option, index): [ElementField, readonly ScriptError[]] => [optionLabelField(option.id), optionLabels[index] ?? []]),
      ...(Object.entries(expressionFields) as [ElementField, readonly ScriptError[]][]),
    ];
    return new Map(fields.flatMap(([field, errors]) => errors.map((error): [string, ElementField] => [scriptErrorKey(error), field])));
  }

  return {
    evaluation,
    variables,
    variableEntries,
    unknownVariables,
    unknownResources,
    usesOf,
    hasResource,
    tableOf,
    elementStyleOf,
    referencedKeys,
    referencedResources,
    renderedContent,
    renderedOptionLabels,
    numberSettings,
    inputValues,
    elementErrors,
    groupErrors,
    hiddenIds,
    isHidden,
    groupErrorsOf,
    conditionErrorsOf,
    contentOf,
    choiceKeysOf,
    optionLabelsOf,
    numberSettingsOf,
    valueOf,
    errorsOf,
    fieldErrorsOf,
    imageOf,
    errorFieldsOf,
    isNameTakenByOthers,
    isDeclared,
    isUniquelyDefined,
  };
});

function parseElement(element: SheetElement, values: Values): ParsedElement {
  const parsed = parseElementContent(element, values);
  return {
    ...parsed,
    ...(element.style.trim() === "" ? {} : { style: parseExpressionField(element.style) }),
    ...(element.visibleWhen.trim() === "" ? {} : { visibleWhen: parseExpressionField(element.visibleWhen) }),
  };
}

function parseGroup(group: SheetGroup): ParsedGroup {
  return group.visibleWhen.trim() === "" ? { group } : { group, visibleWhen: parseExpressionField(group.visibleWhen) };
}

function parseElementContent(element: SheetElement, values: Values): ParsedElement {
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
    case "image":
      return element.source.trim() === "" ? { element } : { element, source: parseExpressionField(element.source) };
  }
}

function definitionsOf({ element, content, numberFields: fields }: ParsedElement, values: Values): VariableDefinition<VariableOrigin>[] {
  const origin: VariableOrigin = { kind: "element", elementId: element.id };

  switch (element.type) {
    case "text":
    case "label":
    case "image":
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

function referencedKey(tab: string, target: string) {
  const prefix = referenceTarget(tab, "");
  const key = target.slice(prefix.length);
  return target.startsWith(prefix) && isValidIdentifier(key) ? key : undefined;
}

function tableCellUses(table: SheetTable): TableCellUse[] {
  const uses = new Map<string, TableCellUse>();
  table.columns.forEach((column, columnIndex) => {
    table.rows.forEach((row, rowIndex) => {
      const cell = row[columnIndex];
      if (!isReferenceColumnType(column.type) || typeof cell !== "string") {
        return;
      }
      const target = referenceTarget(column.type, cell);
      const id = `${target} ${column.key}`;
      const use = uses.get(id) ?? { kind: "table", target, table: table.key, column: column.key, rows: [] };
      use.rows.push(rowIndex);
      uses.set(id, use);
    });
  });
  return [...uses.values()];
}

function groupUsesIn({ group, visibleWhen }: ParsedGroup): GroupUse[] {
  return visibleWhen?.ok
    ? expressionOccurrences(visibleWhen.value).map((occurrence) => ({
        kind: "group",
        target: occurrence.target,
        groupId: group.id,
        group: group.key,
        span: occurrence.span,
        expression: group.visibleWhen.slice(occurrence.expression.start, occurrence.expression.end),
        expressionStart: occurrence.expression.start,
      }))
    : [];
}

function usesIn({ element, content, optionLabels, numberFields: fields, source, style, visibleWhen }: ParsedElement): ElementUse[] {
  const toUse =
    (field: ElementField, source: string) =>
    (occurrence: Occurrence): ElementUse => ({
      kind: "element",
      target: occurrence.target,
      elementId: element.id,
      field,
      span: occurrence.span,
      expression: source.slice(occurrence.expression.start, occurrence.expression.end),
      expressionStart: occurrence.expression.start,
      ...(occurrence.controlOption === undefined ? {} : { controlOption: occurrence.controlOption }),
    });
  const contentUses = content === undefined ? [] : templateOccurrences(content).map(toUse("content", content.source));
  const optionUses =
    element.type !== "choice" || optionLabels === undefined
      ? []
      : element.options.flatMap((option, index) => {
          const label = optionLabels[index];
          return label === undefined ? [] : templateOccurrences(label).map(toUse(optionLabelField(option.id), label.source));
        });
  const fieldUses =
    element.type !== "number" || fields === undefined
      ? []
      : NUMBER_FIELDS.flatMap((field) => {
          const parsed = fields[field];
          return parsed.ok ? expressionOccurrences(parsed.value).map(toUse(field, element[field])) : [];
        });
  const sourceUses = element.type === "image" && source?.ok ? expressionOccurrences(source.value).map(toUse("source", element.source)) : [];
  const styleUses = style?.ok ? expressionOccurrences(style.value).map(toUse("style", element.style)) : [];
  const visibilityUses = visibleWhen?.ok ? expressionOccurrences(visibleWhen.value).map(toUse("visibleWhen", element.visibleWhen)) : [];
  return [...contentUses, ...optionUses, ...fieldUses, ...sourceUses, ...styleUses, ...visibilityUses];
}

function inputValueOf(element: SheetElement, values: Values, min: Result<number> | undefined): Value | undefined {
  switch (element.type) {
    case "text":
    case "label":
    case "image":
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

function evaluateImage(parsed: Result<Expression>, scope: Scope): Result<ReferenceValue> {
  if (!parsed.ok) {
    return parsed;
  }
  const result = evaluateExpression(parsed.value, scope);
  if (!result.ok) {
    return result;
  }
  return isImageReference(result.value)
    ? success(result.value)
    : failure(scriptError("expectedType", { expected: "image", actual: typeOf(result.value) }, parsed.value.span));
}

function evaluateCondition(parsed: Result<Expression>, scope: Scope): Result<boolean> {
  if (!parsed.ok) {
    return parsed;
  }
  const result = evaluateExpression(parsed.value, scope);
  if (!result.ok) {
    return result;
  }
  return typeof result.value === "boolean"
    ? success(result.value)
    : failure(scriptError("expectedType", { expected: "boolean", actual: typeOf(result.value) }, parsed.value.span));
}

function isFalse(condition: Result<boolean> | undefined) {
  return condition?.ok === true && !condition.value;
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
