import { defineStore } from "pinia";
import { computed } from "vue";

import {
  appliedStyleProperties,
  argumentField,
  elementStyleDefaults,
  isFillableElement,
  optionLabelField,
  type ButtonElement,
  type ElementField,
  type ElementOfType,
  type ElementStyleDefaults,
  type SheetElement,
} from "@/model/elements";
import { RESOURCE_KINDS } from "@/model/resource-kinds";
import { pickResources, type ResourceContents, type ResourceKind } from "@/model/resources";
import type { Sheet } from "@/model/sheet";
import type { SheetGroup } from "@/model/sheet-groups";
import { iconKeys } from "@/model/sheet-icons";
import type { SheetTable } from "@/model/sheet-tables";
import {
  checkFunctions,
  declarationChoiceKeys,
  evaluateExpression,
  fixedValueOf,
  functionBodyOccurrences,
  functionTarget,
  FUNCTION_TAB,
  parseFunctionBody,
  parseNamedStyle,
  runFunction,
  sourceLiteral,
  evaluateStyle,
  styleOfValue,
  evaluateVariables,
  expressionOccurrences,
  failure,
  isReferenceColumnType,
  isMapValue,
  isValidIdentifier,
  parseExpressionField,
  parseTemplate,
  parseTemplateCell,
  referenceTarget,
  renderInlineTemplate,
  renderTemplate,
  richTextOf,
  scriptError,
  scriptErrorKey,
  STYLE_TAB,
  success,
  TABLE_TAB,
  templateDeclarations,
  templateOccurrences,
  typeOf,
  type ControlOptionPlace,
  type Expression,
  type Evaluation,
  type FunctionWorld,
  type NumberFormat,
  type Occurrence,
  type ParsedFunction,
  type RunArgument,
  type RunFailure,
  type ReferenceTab,
  type ReferenceValue,
  type RenderedPart,
  type Result,
  type Scope,
  type ScriptError,
  type Span,
  type StylePropertyName,
  type Template,
  type TemplateOptions,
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
import { calledFunctions } from "@/script/function-check";
import { raise } from "@/script/errors";
import { isImageReference, isRichString } from "@/script/values";
import { isValidDecimals, MAX_DECIMALS } from "@/script/number-format";
import { stableLookup, stableSet } from "@/composables/stable-computed";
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

export interface FunctionUse {
  kind: "function";
  target: string;
  function: string;
  span: Span;
  expression: string;
  expressionStart: number;
}

export interface StyleUse {
  kind: "style";
  target: string;
  style: string;
  span: Span;
  expression: string;
  expressionStart: number;
}

export type Use = ElementUse | TableCellUse | GroupUse | MemberUse | FunctionUse | StyleUse;

export type ButtonRun = { ok: true; values: Values } | ({ ok: false } & RunFailure);

export const GROUP_TAB = "group";

export type UnknownResourceTab = ReferenceTab | typeof TABLE_TAB | typeof STYLE_TAB;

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

export type ElementStyle = ElementStyleDefaults & Pick<ValueStyle, "color" | "background" | "boxBackground">;

export interface ElementProblem {
  error: ScriptError;
  field: ElementField | undefined;
}

export interface ElementFieldErrors {
  content: ScriptError[];
  optionLabels: ScriptError[][];
  min: ScriptError[];
  max: ScriptError[];
  step: ScriptError[];
  segments: ScriptError[];
  decimals: ScriptError[];
  unit: ScriptError[];
  source: ScriptError[];
  style: ScriptError[];
  visibleWhen: ScriptError[];
  enabledWhen: ScriptError[];
  confirmation: ScriptError[];
  function: ScriptError[];
  arguments: Record<string, ScriptError[]>;
}

interface ParsedElement {
  element: SheetElement;
  style?: Result<Expression>;
  content?: Template;
  optionLabels?: Template[];
  numberFields?: NumberFieldExpressions;
  decimals?: Result<Expression>;
  unit?: Template;
  source?: Result<Expression>;
  visibleWhen?: Result<Expression>;
  enabledWhen?: Result<Expression>;
  confirmation?: Template;
  arguments?: Map<string, Result<Expression>>;
}

interface ElementNumberFormat {
  format: NumberFormat;
  decimals: ScriptError[];
  unit: ScriptError[];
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
    table: new Set(sheetStore.tables.map((table) => table.key)),
  }));

  const tablesByKey = computed(() => new Map(sheetStore.tables.map((table) => [table.key, table])));

  const parsedStyles = computed(() => new Map(sheetStore.styles.map((style) => [style.key, parseNamedStyle(style.style)])));

  const evaluation = computed(() => evaluateVariables(definitions.value, { hasResource, tableOf }, parsedStyles.value));

  const parsedFunctions = computed(
    () =>
      new Map(
        sheetStore.functions.map((sheetFunction): [string, ParsedFunction] => [
          sheetFunction.name,
          { ...sheetFunction, body: parseFunctionBody(sheetFunction.body) },
        ]),
      ),
  );

  const variableNames = computed(() => [...evaluation.value.variables.keys()].sort((a, b) => a.localeCompare(b)));

  const assignableNames = computed(() => variableNames.value.filter(isAssignable));

  const functionErrors = computed(() =>
    checkFunctions([...parsedFunctions.value.values()], {
      functions: parsedFunctions.value,
      isSheetVariable: (name) => evaluation.value.variables.has(name),
      isAssignable,
      hasResource,
      tableOf,
      styleOf,
    }),
  );

  const brokenFunctions = computed(() => {
    const broken = new Map<string, string>();
    for (const name of parsedFunctions.value.keys()) {
      const failing = reachableFunctions(name).find((reached) => (functionErrors.value.get(reached) ?? []).length > 0);
      if (failing !== undefined) {
        broken.set(name, failing);
      }
    }
    return broken;
  });

  const choiceKeys = computed(() => {
    const declared = new Map<string, readonly string[]>();
    for (const { content } of parsedElements.value) {
      for (const declaration of content === undefined ? [] : templateDeclarations(content)) {
        const keys = declarationChoiceKeys(declaration, evaluation.value);
        if (keys !== undefined) {
          declared.set(declaration.name, keys);
        }
      }
    }
    const keys = new Map<string, readonly string[]>();
    const add = (name: string, added: readonly string[]) => keys.set(name, [...(keys.get(name) ?? []), ...added]);
    for (const element of sheetStore.elements) {
      if (element.type === "choice" && element.name !== "") {
        add(
          element.name,
          element.options.map((option) => option.key),
        );
      }
    }
    declared.forEach((added, name) => add(name, added));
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
      [
        ...readingOrder.flatMap(usesIn),
        ...parsedGroups.value.flatMap(groupUsesIn),
        ...memberUses,
        ...sheetStore.tables.flatMap(tableCellUses),
        ...[...parsedFunctions.value.values()].flatMap(functionUsesIn),
        ...sheetStore.styles.flatMap((style) => styleUsesIn(style.key, style.style, parsedStyles.value.get(style.key))),
      ],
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

  const unknownFunctions = computed(() =>
    unknownEntries(
      (target) => {
        const name = referencedKey(FUNCTION_TAB, target);
        return name === undefined || parsedFunctions.value.has(name) ? undefined : name;
      },
      (name) => scriptError("unknownFunction", { name }),
    ),
  );

  const unknownResources = computed((): Record<UnknownResourceTab, UnknownResourceEntry[]> => ({
    color: unknownResourcesOf("color"),
    icon: unknownResourcesOf("icon"),
    image: unknownResourcesOf("image"),
    table: unknownResourcesOf(TABLE_TAB),
    style: unknownResourcesOf(STYLE_TAB),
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
        styles.set(element.id, style.ok ? evaluateStyle(style.value, evaluation.value) : style);
      }
    }
    return styles;
  });

  const renderedContent = computed(() => {
    const rendered = new Map<string, RenderedPart[]>();
    for (const { element, content } of parsedElements.value) {
      if (content !== undefined) {
        rendered.set(element.id, isBlockField(element) ? renderTemplate(content, evaluation.value) : renderInlineTemplate(content, evaluation.value));
      }
    }
    return rendered;
  });

  const renderedTableCells = computed(() => new Map(sheetStore.tables.map((table) => [table.key, renderedCellsOf(table, evaluation.value)])));

  const renderedOptionLabels = computed(() => {
    const rendered = new Map<string, RenderedPart[][]>();
    for (const { element, optionLabels } of parsedElements.value) {
      if (optionLabels !== undefined) {
        rendered.set(
          element.id,
          optionLabels.map((label) => renderInlineTemplate(label, evaluation.value)),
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

  const numberFormats = computed(() => {
    const formats = new Map<string, ElementNumberFormat>();
    for (const parsed of parsedElements.value) {
      if (parsed.element.type === "number") {
        formats.set(parsed.element.id, evaluateNumberFormat(parsed.element, parsed, evaluation.value));
      }
    }
    return formats;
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

  const enabledConditions = computed(() => {
    const conditions = new Map<string, Result<boolean>>();
    for (const { element, enabledWhen } of parsedElements.value) {
      if (enabledWhen !== undefined) {
        conditions.set(element.id, evaluateCondition(enabledWhen, evaluation.value));
      }
    }
    return conditions;
  });

  const buttonProblems = computed(() => {
    const problems = new Map<string, ButtonProblems>();
    for (const parsed of parsedElements.value) {
      if (parsed.element.type === "button") {
        problems.set(parsed.element.id, problemsOfButton(parsed.element, parsed.arguments ?? new Map()));
      }
    }
    return problems;
  });

  const renderedConfirmations = computed(() => {
    const rendered = new Map<string, RenderedPart[]>();
    for (const { element, confirmation } of parsedElements.value) {
      if (confirmation !== undefined) {
        rendered.set(element.id, renderInlineTemplate(confirmation, evaluation.value));
      }
    }
    return rendered;
  });

  const hiddenIds = stableSet(
    () =>
      new Set(
        sheetStore.elements
          .filter(
            (element) => isFalse(elementConditions.value.get(element.id)) || (element.group !== null && isFalse(groupConditions.value.get(element.group))),
          )
          .map((element) => element.id),
      ),
  );
  const disabledIds = stableSet(
    () =>
      new Set(
        sheetStore.elements
          .filter((element) => (element.type === "button" && !isRunnable(element.id)) || isFalse(enabledConditions.value.get(element.id)))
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
  const stableContent = stableLookup(() => renderedContent.value);
  const stableOptionLabels = stableLookup(() => renderedOptionLabels.value);
  const stableTableCells = stableLookup(() => renderedTableCells.value);
  const stableNumberSettings = stableLookup(() => numberSettings.value);
  const stableNumberFormats = stableLookup(() => numberFormats.value);
  const stableImageSources = stableLookup(() => imageSources.value);
  const stableInputValues = stableLookup(() => inputValues.value);
  const stableElementStyles = stableLookup(() => elementStyles.value);

  const elementProblems = computed(() => {
    const declarationErrors = new Map<string, ScriptError[]>();
    for (const variable of variables.value) {
      if (!variable.result.ok) {
        const { error } = variable.result;
        variable.definitions.forEach(({ origin }) => declarationErrors.set(origin.elementId, [...(declarationErrors.get(origin.elementId) ?? []), error]));
      }
    }
    return new Map(sheetStore.elements.map((element) => [element.id, problemsIn(errorsPerField(element.id), declarationErrors.get(element.id) ?? [])]));
  });

  function problemsIn(fields: readonly [ElementField, readonly ScriptError[]][], others: readonly ScriptError[]): ElementProblem[] {
    const problems = new Map<string, ElementProblem>();
    for (const [field, errors] of fields) {
      errors.forEach((error) => problems.set(JSON.stringify([field, scriptErrorKey(error)]), { error, field }));
    }
    const reported = new Set([...problems.values()].map(({ error }) => scriptErrorKey(error)));
    for (const error of others) {
      const key = scriptErrorKey(error);
      if (!reported.has(key)) {
        reported.add(key);
        problems.set(key, { error, field: undefined });
      }
    }
    return [...problems.values()];
  }

  const groupErrors = computed(
    () => new Map([...groupConditions.value].flatMap(([groupId, result]): [string, ScriptError[]][] => (result.ok ? [] : [[groupId, [result.error]]]))),
  );

  function isAssignable(name: string) {
    const [definition, ...others] = definitionsNamed(name);
    if (definition === undefined || others.length > 0) {
      return false;
    }
    if (definition.origin.kind === "declaration") {
      const fixed = definition.source.kind === "expression" ? fixedValueOf(definition.source.expression) : undefined;
      return fixed !== undefined && ["number", "string", "boolean"].includes(typeof fixed.value);
    }
    const element = sheetStore.findElement(definition.origin.elementId);
    return element?.type === "number" || element?.type === "checkbox" || element?.type === "choice";
  }

  function reachableFunctions(name: string): string[] {
    const reached = new Set<string>();
    const visit = (current: string) => {
      if (reached.has(current)) {
        return;
      }
      reached.add(current);
      calledFunctions(parsedFunctions.value.get(current)?.body.statements ?? []).forEach((call) => visit(call.name.name));
    };
    visit(name);
    return [...reached];
  }

  function problemsOfButton(element: ButtonElement, parsedArguments: ReadonlyMap<string, Result<Expression>>): ButtonProblems {
    if (element.function === "") {
      return { function: [scriptError("functionRequired", {})], arguments: {} };
    }
    const called = parsedFunctions.value.get(element.function);
    if (called === undefined) {
      return { function: [scriptError("unknownFunction", { name: element.function })], arguments: {} };
    }
    const failing = brokenFunctions.value.get(element.function);
    const functionProblems = failing === undefined ? [] : [scriptError("functionHasErrors", { name: failing })];
    const argumentProblems = Object.fromEntries(
      called.params.map((param) => [param.name, argumentProblemsOf(param.name, param.ref, parsedArguments.get(param.name))]),
    );
    return { function: functionProblems, arguments: argumentProblems };
  }

  function argumentProblemsOf(parameter: string, ref: boolean, parsed: Result<Expression> | undefined): ScriptError[] {
    if (parsed === undefined) {
      return [scriptError("missingArgument", { parameter })];
    }
    if (!parsed.ok) {
      return [parsed.error];
    }
    if (!ref) {
      const result = evaluateExpression(parsed.value, evaluation.value);
      return result.ok ? [] : [result.error];
    }
    const expression = parsed.value;
    if (expression.kind !== "identifier") {
      return [scriptError("notAReference", { parameter }, expression.span)];
    }
    if (!evaluation.value.variables.has(expression.name)) {
      return [scriptError("unknownVariable", { name: expression.name }, expression.span)];
    }
    return isAssignable(expression.name) ? [] : [scriptError("notAssignable", { name: expression.name }, expression.span)];
  }

  function isRunnable(elementId: string) {
    const problems = buttonProblems.value.get(elementId);
    return problems !== undefined && problems.function.length === 0 && Object.values(problems.arguments).every((errors) => errors.length === 0);
  }

  function isDisabled(elementId: string) {
    return disabledIds.value.has(elementId);
  }

  function confirmationOf(elementId: string): RenderedPart[] {
    return renderedConfirmations.value.get(elementId) ?? [];
  }

  function functionErrorsOf(name: string): ScriptError[] {
    return functionErrors.value.get(name) ?? [];
  }

  function checkFunctionDraft(draft: ParsedFunction, replacing?: string): ScriptError[] {
    const functions = new Map(parsedFunctions.value);
    if (replacing !== undefined) {
      functions.delete(replacing);
    }
    functions.set(draft.name, draft);
    return (
      checkFunctions([...functions.values()], {
        functions,
        isSheetVariable: (name) => evaluation.value.variables.has(name),
        isAssignable,
        hasResource,
        tableOf,
        styleOf,
      }).get(draft.name) ?? []
    );
  }

  function evaluationWith(values: Values): Evaluation<VariableOrigin> {
    const parsed = sheetStore.elements.map((element) => parseElement(element, values));
    return evaluateVariables(
      parsed.flatMap((element) => definitionsOf(element, values)),
      { hasResource, tableOf },
      parsedStyles.value,
    );
  }

  function runButton(elementId: string, random: () => number = Math.random): ButtonRun | undefined {
    const element = sheetStore.findElement(elementId);
    const parsed = parsedElements.value.find((candidate) => candidate.element.id === elementId);
    if (element?.type !== "button" || parsed === undefined || !isRunnable(elementId)) {
      return undefined;
    }
    const called = parsedFunctions.value.get(element.function);
    const args = (called?.params ?? []).map((param): RunArgument => {
      const argument = parsed.arguments?.get(param.name);
      const expression = argument?.ok ? argument.value : undefined;
      if (param.ref) {
        return { kind: "ref", name: expression?.kind === "identifier" ? expression.name : "" };
      }
      const result = expression === undefined ? undefined : evaluateExpression(expression, evaluation.value);
      return { kind: "value", value: result?.ok ? result.value : false };
    });
    const world = workingWorld(sheetStore.values, random);
    const result = runFunction(parsedFunctions.value, element.function, args, world);
    return result.ok ? { ok: true, values: world.values } : result;
  }

  function workingWorld(initial: Values, random: () => number): FunctionWorld & { values: Values } {
    const values: Values = { ...initial };
    let current: Evaluation<VariableOrigin> | undefined;
    const now = () => (current ??= evaluationWith(values));
    return {
      values,
      random,
      hasResource,
      tableOf,
      styleOf: (key) => now().styleOf?.(key),
      read: (name) => now().variables.get(name)?.result,
      write: (name, value, span) => {
        writeValue(values, now(), name, value, span);
        current = undefined;
      },
    };
  }

  function writeValue(values: Values, state: Evaluation<VariableOrigin>, name: string, value: Value, span: Span) {
    const definitions = state.variables.get(name)?.definitions ?? [];
    const [definition] = definitions;
    if (definition === undefined) {
      return raise("unknownVariable", { name }, span);
    }
    if (definitions.length > 1 || !isAssignable(name)) {
      return raise("notAssignable", { name }, span);
    }
    if (isRichString(value)) {
      return raise("plainTextRequired", {}, span);
    }
    const { origin } = definition;
    if (origin.kind === "element") {
      const element = sheetStore.findElement(origin.elementId);
      const expected = element?.type === "number" ? "number" : element?.type === "checkbox" ? "boolean" : "string";
      if (typeof value !== expected) {
        return raise("expectedType", { expected, actual: typeOf(value) }, span);
      }
      if (element?.type === "choice" && !element.options.some((option) => option.key === value)) {
        return raise("notAnOption", { value: String(value) }, span);
      }
      values[origin.elementId] = value as number | boolean | string;
      return;
    }
    const fixed = definition.source.kind === "expression" ? fixedValueOf(definition.source.expression) : undefined;
    const expected = fixed === undefined ? "number" : typeOf(fixed.value);
    if (typeOf(value) !== expected) {
      return raise("expectedType", { expected, actual: typeOf(value) }, span);
    }
    const text = values[origin.elementId];
    if (typeof text !== "string") {
      return raise("notAssignable", { name }, span);
    }
    const declaration = templateDeclarations(parseTemplate(text, { allowDeclarations: true })).find((candidate) => candidate.name === name);
    const keys = declaration === undefined ? undefined : declarationChoiceKeys(declaration, state);
    if (typeof value === "string" && keys !== undefined && !keys.includes(value)) {
      return raise("notAnOption", { value }, span);
    }
    values[origin.elementId] = text.slice(0, origin.valueSpan.start) + sourceLiteral(value) + text.slice(origin.valueSpan.end);
  }

  function hasResource(tab: ReferenceTab, key: string) {
    return resourceKeys.value[tab].has(key);
  }

  function tableOf(key: string): SheetTable | undefined {
    return tablesByKey.value.get(key);
  }

  function styleOf(key: string): Result<Value> | undefined {
    return evaluation.value.styles.get(key);
  }

  function namedStyleOf(key: string): ValueStyle | undefined {
    const result = styleOf(key);
    if (!result?.ok || !isMapValue(result.value)) {
      return undefined;
    }
    const style = styleOfValue(result.value, { start: 0, end: 0 });
    return style.ok ? style.value : undefined;
  }

  const blockStyleKeys = computed(
    (): ReadonlySet<string> => new Set(sheetStore.styles.filter((style) => namedStyleOf(style.key)?.block === true).map((style) => style.key)),
  );

  function namedStylesOf(keys: readonly string[]): ValueStyle {
    return Object.assign({}, ...keys.map((key) => namedStyleOf(key) ?? {})) as ValueStyle;
  }

  function styleErrorsOf(key: string): ScriptError[] {
    const result = styleOf(key);
    return result === undefined || result.ok ? [] : [result.error];
  }

  function styleOfSource(source: string): Result<ValueStyle> {
    const parsed = parseNamedStyle(source);
    return parsed.ok ? evaluateStyle(parsed.value, evaluation.value) : parsed;
  }

  function evaluateStyleDraft(key: string | null, nextKey: string, source: string): Result<ValueStyle> {
    const styles = new Map(parsedStyles.value);
    if (key !== null) {
      styles.delete(key);
    }
    styles.set(nextKey, parseNamedStyle(source));
    const result = evaluateVariables(definitions.value, { hasResource, tableOf }, styles).styles.get(nextKey);
    if (result === undefined || !result.ok) {
      return result ?? failure(scriptError("unknownResource", { tab: STYLE_TAB, key: nextKey }));
    }
    return isMapValue(result.value)
      ? success(Object.fromEntries(result.value) as ValueStyle)
      : failure(scriptError("expectedType", { expected: "map", actual: typeOf(result.value) }));
  }

  function isKnownResource(tab: UnknownResourceTab, key: string) {
    if (tab === TABLE_TAB) {
      return tablesByKey.value.has(key);
    }
    return tab === STYLE_TAB ? parsedStyles.value.has(key) : hasResource(tab, key);
  }

  function elementStyleOf(element: SheetElement): ElementStyle {
    const style = stableElementStyles(element.id);
    const applied = appliedStyleProperties(element);
    const written = style?.ok ? Object.entries(style.value).filter(([name]) => applied.has(name as StylePropertyName)) : [];
    return { ...elementStyleDefaults(element), ...Object.fromEntries(written) };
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
    const keys = new Map(RESOURCE_KINDS.map((kind) => [kind.referenceTab, new Set(referencedKeys(kind.referenceTab, elementIds))]));
    let resources = pickedResources((kind) => [...(keys.get(kind.referenceTab) ?? [])]);
    for (;;) {
      const before = [...keys.values()].reduce((count, tabKeys) => count + tabKeys.size, 0);
      for (const kind of RESOURCE_KINDS) {
        for (const content of Object.values(resources.get(kind) ?? {})) {
          for (const reference of kind.referencesOf?.(content) ?? []) {
            keys.get(reference.referenceTab)?.add(reference.key);
          }
        }
      }
      if ([...keys.values()].reduce((count, tabKeys) => count + tabKeys.size, 0) === before) {
        break;
      }
      resources = pickedResources((kind) => [...(keys.get(kind.referenceTab) ?? [])]);
    }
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
    return choiceKeys.value.get(name) ?? [];
  }

  function contentOf(elementId: string): RenderedPart[] {
    return stableContent(elementId) ?? [];
  }

  function tableCellsOf(tableKey: string): readonly (readonly (RenderedPart[] | undefined)[])[] {
    return stableTableCells(tableKey) ?? [];
  }

  function optionLabelsOf(elementId: string): RenderedPart[][] {
    return stableOptionLabels(elementId) ?? [];
  }

  function numberSettingsOf(elementId: string): Result<NumberSettings> | undefined {
    return stableNumberSettings(elementId);
  }

  function imageOf(elementId: string): Result<ReferenceValue> | undefined {
    return stableImageSources(elementId);
  }

  function valueOf(elementId: string): Value | undefined {
    return stableInputValues(elementId);
  }

  function problemsOf(elementId: string): ElementProblem[] {
    return elementProblems.value.get(elementId) ?? [];
  }

  function errorsOf(elementId: string): ScriptError[] {
    return problemsOf(elementId).map(({ error }) => error);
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

  function renderSource(source: string, options: TemplateOptions, blocks: boolean): RenderedPart[] {
    const template = parseTemplate(source, options);
    return blocks ? renderTemplate(template, evaluation.value) : renderInlineTemplate(template, evaluation.value);
  }

  function numberFormatOf(elementId: string): NumberFormat | undefined {
    return stableNumberFormats(elementId)?.format;
  }

  function fieldErrorsOf(elementId: string): ElementFieldErrors {
    const fields = numberFields.value.get(elementId);
    const style = elementStyles.value.get(elementId);
    const source = imageSources.value.get(elementId);
    const visibleWhen = elementConditions.value.get(elementId);
    const enabledWhen = enabledConditions.value.get(elementId);
    const button = buttonProblems.value.get(elementId);
    const numberFormat = numberFormats.value.get(elementId);
    return {
      content: partErrors(contentOf(elementId)),
      optionLabels: optionLabelsOf(elementId).map(partErrors),
      ...(fields === undefined ? { min: [], max: [], step: [], segments: [] } : numberFieldErrors(fields)),
      decimals: numberFormat?.decimals ?? [],
      unit: numberFormat?.unit ?? [],
      source: source === undefined || source.ok ? [] : [source.error],
      style: style === undefined || style.ok ? [] : [style.error],
      visibleWhen: visibleWhen === undefined || visibleWhen.ok ? [] : [visibleWhen.error],
      enabledWhen: enabledWhen === undefined || enabledWhen.ok ? [] : [enabledWhen.error],
      confirmation: partErrors(confirmationOf(elementId)),
      function: button?.function ?? [],
      arguments: button?.arguments ?? {},
    };
  }

  function errorsPerField(elementId: string): [ElementField, readonly ScriptError[]][] {
    const { content, optionLabels, arguments: argumentErrors, ...expressionFields } = fieldErrorsOf(elementId);
    const element = sheetStore.findElement(elementId);
    const options = element?.type === "choice" ? element.options : [];
    return [
      [element?.type === "button" ? "label" : "content", content],
      ...options.map((option, index): [ElementField, readonly ScriptError[]] => [optionLabelField(option.id), optionLabels[index] ?? []]),
      ...Object.entries(argumentErrors).map(([parameter, errors]): [ElementField, readonly ScriptError[]] => [argumentField(parameter), errors]),
      ...(Object.entries(expressionFields) as [ElementField, readonly ScriptError[]][]),
    ];
  }

  return {
    evaluation,
    variables,
    variableNames,
    assignableNames,
    parsedFunctions,
    variableEntries,
    unknownVariables,
    unknownFunctions,
    isAssignable,
    isDisabled,
    isRunnable,
    confirmationOf,
    functionErrorsOf,
    checkFunctionDraft,
    runButton,
    unknownResources,
    usesOf,
    hasResource,
    tableOf,
    styleOf,
    namedStyleOf,
    namedStylesOf,
    blockStyleKeys,
    styleErrorsOf,
    styleOfSource,
    evaluateStyleDraft,
    elementStyleOf,
    referencedKeys,
    referencedResources,
    renderedContent,
    renderedOptionLabels,
    numberSettings,
    inputValues,
    groupErrors,
    hiddenIds,
    isHidden,
    groupErrorsOf,
    conditionErrorsOf,
    contentOf,
    tableCellsOf,
    choiceKeysOf,
    optionLabelsOf,
    numberSettingsOf,
    numberFormatOf,
    renderSource,
    valueOf,
    errorsOf,
    fieldErrorsOf,
    imageOf,
    problemsOf,
    isNameTakenByOthers,
    isDeclared,
    isUniquelyDefined,
  };
});

interface ButtonProblems {
  function: ScriptError[];
  arguments: Record<string, ScriptError[]>;
}

function parseElement(element: SheetElement, values: Values): ParsedElement {
  const parsed = parseElementContent(element, values);
  const enabledWhen = isFillableElement(element) && element.enabledWhen.trim() !== "" ? { enabledWhen: parseExpressionField(element.enabledWhen) } : {};
  return {
    ...parsed,
    ...enabledWhen,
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
        ...(element.decimals.trim() === "" ? {} : { decimals: parseExpressionField(element.decimals) }),
        ...(element.unit.trim() === "" ? {} : { unit: parseTemplate(element.unit, { allowDeclarations: false }) }),
      };
    case "choice":
      return { element, optionLabels: element.options.map((option) => parseTemplate(option.label, { allowDeclarations: false })) };
    case "checkbox":
    case "shape":
      return { element };
    case "image":
      return element.source.trim() === "" ? { element } : { element, source: parseExpressionField(element.source) };
    case "button":
      return {
        element,
        content: parseTemplate(element.label, { allowDeclarations: false }),
        ...(element.confirmation.trim() === "" ? {} : { confirmation: parseTemplate(element.confirmation, { allowDeclarations: false }) }),
        arguments: new Map(
          Object.entries(element.arguments).flatMap(([parameter, source]) =>
            source.trim() === "" ? [] : [[parameter, parseExpressionField(source)] as const],
          ),
        ),
      };
  }
}

function definitionsOf({ element, content, numberFields: fields }: ParsedElement, values: Values): VariableDefinition<VariableOrigin>[] {
  const origin: VariableOrigin = { kind: "element", elementId: element.id };

  switch (element.type) {
    case "text":
    case "label":
    case "image":
    case "button":
    case "shape":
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
      for (const target of typeof cell === "string" ? cellTargets(column.type, cell) : []) {
        const id = `${target} ${column.key}`;
        const use = uses.get(id) ?? { kind: "table", target, table: table.key, column: column.key, rows: [] };
        if (use.rows.at(-1) !== rowIndex) {
          use.rows.push(rowIndex);
        }
        uses.set(id, use);
      }
    });
  });
  return [...uses.values()];
}

function cellTargets(type: SheetTable["columns"][number]["type"], cell: string): string[] {
  if (type === "template") {
    return templateOccurrences(parseTemplateCell(cell)).map((occurrence) => occurrence.target);
  }
  return isReferenceColumnType(type) ? [referenceTarget(type, cell)] : [];
}

function renderedCellsOf(table: SheetTable, scope: Scope): (RenderedPart[] | undefined)[][] {
  const templateColumns = table.columns.map((column) => column.type === "template");
  return table.rows.map((row) =>
    row.map((cell, index) => (templateColumns[index] === true && typeof cell === "string" ? renderTemplate(parseTemplateCell(cell), scope) : undefined)),
  );
}

function isBlockField(element: SheetElement) {
  return element.type === "text" || element.type === "textarea";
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

function functionUsesIn({ name, body }: ParsedFunction): FunctionUse[] {
  return functionBodyOccurrences(body).map((occurrence) => ({
    kind: "function",
    target: occurrence.target,
    function: name,
    span: occurrence.span,
    expression: body.source.slice(occurrence.expression.start, occurrence.expression.end),
    expressionStart: occurrence.expression.start,
  }));
}

function styleUsesIn(key: string, source: string, parsed: Result<Expression> | undefined): StyleUse[] {
  return parsed?.ok && source.trim() !== ""
    ? expressionOccurrences(parsed.value).map((occurrence) => ({
        kind: "style",
        target: occurrence.target,
        style: key,
        span: occurrence.span,
        expression: source.slice(occurrence.expression.start, occurrence.expression.end),
        expressionStart: occurrence.expression.start,
      }))
    : [];
}

function buttonUsesIn(
  element: SheetElement,
  parsed: ParsedElement,
  toUse: (field: ElementField, source: string) => (occurrence: Occurrence) => ElementUse,
): ElementUse[] {
  if (element.type !== "button") {
    return [];
  }
  const functionUse: ElementUse[] =
    element.function === ""
      ? []
      : [
          {
            kind: "element",
            target: functionTarget(element.function),
            elementId: element.id,
            field: "function",
            span: { start: 0, end: element.function.length },
            expression: element.function,
            expressionStart: 0,
          },
        ];
  const argumentUses = [...(parsed.arguments ?? [])].flatMap(([parameter, argument]) =>
    argument.ok ? expressionOccurrences(argument.value).map(toUse(argumentField(parameter), element.arguments[parameter] ?? "")) : [],
  );
  const confirmationUses =
    parsed.confirmation === undefined ? [] : templateOccurrences(parsed.confirmation).map(toUse("confirmation", parsed.confirmation.source));
  return [...functionUse, ...argumentUses, ...confirmationUses];
}

function usesIn(parsed: ParsedElement): ElementUse[] {
  const { element, content, optionLabels, numberFields: fields, decimals, unit, source, style, visibleWhen, enabledWhen } = parsed;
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
  const contentUses = content === undefined ? [] : templateOccurrences(content).map(toUse(element.type === "button" ? "label" : "content", content.source));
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
  const formatUses =
    element.type !== "number"
      ? []
      : [
          ...(decimals?.ok ? expressionOccurrences(decimals.value).map(toUse("decimals", element.decimals)) : []),
          ...(unit === undefined ? [] : templateOccurrences(unit).map(toUse("unit", unit.source))),
        ];
  const sourceUses = element.type === "image" && source?.ok ? expressionOccurrences(source.value).map(toUse("source", element.source)) : [];
  const styleUses = style?.ok ? expressionOccurrences(style.value).map(toUse("style", element.style)) : [];
  const visibilityUses = visibleWhen?.ok ? expressionOccurrences(visibleWhen.value).map(toUse("visibleWhen", element.visibleWhen)) : [];
  const enabledUses =
    enabledWhen?.ok && isFillableElement(element) ? expressionOccurrences(enabledWhen.value).map(toUse("enabledWhen", element.enabledWhen)) : [];
  return [
    ...contentUses,
    ...optionUses,
    ...fieldUses,
    ...formatUses,
    ...sourceUses,
    ...styleUses,
    ...visibilityUses,
    ...enabledUses,
    ...buttonUsesIn(element, parsed, toUse),
  ];
}

function inputValueOf(element: SheetElement, values: Values, min: Result<number> | undefined): Value | undefined {
  switch (element.type) {
    case "text":
    case "label":
    case "image":
    case "button":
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

function evaluateNumberFormat(element: ElementOfType<"number">, { decimals, unit }: ParsedElement, scope: Scope): ElementNumberFormat {
  const decimalsResult = decimals === undefined ? success(undefined) : evaluateDecimals(decimals, scope);
  const unitParts = unit === undefined ? [] : renderInlineTemplate(unit, scope);
  const images = unitParts.flatMap((part) => (part.kind === "value" && isImageReference(part.value) ? [scriptError("imageNotJoinable", {}, part.span)] : []));
  const unitErrors = [...partErrors(unitParts), ...images];
  const unitText = unitErrors.length > 0 ? [] : richTextOf(unitParts);
  const format: NumberFormat = {
    ...(decimalsResult.ok && decimalsResult.value !== undefined ? { decimals: decimalsResult.value } : {}),
    ...(element.sign ? { sign: true as const } : {}),
    ...(element.grouping ? { grouping: true as const } : {}),
    ...(unitText.length === 0 ? {} : { unit: unitText }),
  };
  return { format, decimals: decimalsResult.ok ? [] : [decimalsResult.error], unit: unitErrors };
}

function evaluateDecimals(parsed: Result<Expression>, scope: Scope): Result<number> {
  if (!parsed.ok) {
    return parsed;
  }
  const result = evaluateExpression(parsed.value, scope);
  if (!result.ok) {
    return result;
  }
  if (typeof result.value !== "number") {
    return failure(scriptError("expectedType", { expected: "number", actual: typeOf(result.value) }, parsed.value.span));
  }
  return isValidDecimals(result.value) ? success(result.value) : failure(scriptError("invalidDecimals", { max: MAX_DECIMALS }, parsed.value.span));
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
