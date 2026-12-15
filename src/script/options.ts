import { writtenOptions, type OptionEntry, type Span, type ValueOption } from "@/script/ast";
import { DISPLAYS, TAG_DISPLAY, VALUE_DISPLAYS } from "@/script/displays";
import { scriptError, type ScriptError } from "@/script/errors";
import { sourceLiteral, type ValueType } from "@/script/values";

export type InlineControlKind = "checkbox" | "number" | "choice";

export type OptionSubject = InlineControlKind | "value";

type OptionValue = "expression" | "switch" | "display";

type DisplayCondition = "any" | readonly string[];

interface OptionDefinition {
  name: string;
  value: OptionValue;
  subjects: Partial<Record<OptionSubject, DisplayCondition>>;
  required?: readonly OptionSubject[];
  valueTypes?: readonly ValueType[];
}

type TypeCondition = ValueType | "any" | undefined;

const EVERY_SUBJECT = { checkbox: "any", number: "any", choice: "any", value: "any" } as const;
const PROGRESS = ["progress"] as const;
const TAG = [TAG_DISPLAY] as const;
const IMAGE = ["image"] as const;
const NUMBER = ["number"] as const;
const NUMBER_FORMAT = { number: "any", value: TAG } as const;

export const OPTIONS: readonly OptionDefinition[] = [
  { name: "display", value: "display", subjects: EVERY_SUBJECT },
  { name: "min", value: "expression", subjects: { number: "any", value: PROGRESS } },
  { name: "max", value: "expression", subjects: { number: "any", value: PROGRESS } },
  { name: "step", value: "expression", subjects: { number: "any" } },
  { name: "buttons", value: "switch", subjects: { number: "any" } },
  { name: "width", value: "expression", subjects: { number: PROGRESS, value: PROGRESS }, valueTypes: IMAGE },
  { name: "height", value: "expression", subjects: {}, valueTypes: IMAGE },
  { name: "fit", value: "expression", subjects: {}, valueTypes: IMAGE },
  { name: "verticalAlign", value: "expression", subjects: {}, valueTypes: IMAGE },
  { name: "segments", value: "expression", subjects: { number: PROGRESS, value: PROGRESS } },
  { name: "decimals", value: "expression", subjects: NUMBER_FORMAT, valueTypes: NUMBER },
  { name: "sign", value: "switch", subjects: NUMBER_FORMAT, valueTypes: NUMBER },
  { name: "grouping", value: "switch", subjects: NUMBER_FORMAT, valueTypes: NUMBER },
  { name: "unit", value: "expression", subjects: NUMBER_FORMAT, valueTypes: NUMBER },
  { name: "options", value: "expression", subjects: { choice: "any" }, required: ["choice"] },
  { name: "tooltip", value: "expression", subjects: { value: TAG } },
  { name: "style", value: "expression", subjects: EVERY_SUBJECT },
  { name: "enabled", value: "expression", subjects: { checkbox: "any", number: "any", choice: "any" } },
];

export const SUBJECT_DISPLAYS: Record<OptionSubject, readonly string[]> = {
  checkbox: DISPLAYS.checkbox,
  number: DISPLAYS.number,
  choice: DISPLAYS.choice,
  value: [...new Set(Object.values(VALUE_DISPLAYS).flat())],
};

export function isSwitchOption(name: string) {
  return OPTIONS.some((option) => option.name === name && option.value === "switch");
}

export function isOptionName(name: string) {
  return OPTIONS.some((option) => option.name === name);
}

export function optionNames(subject: OptionSubject, display: string | undefined, valueType?: ValueType): string[] {
  return namesFor(subject, display, valueType);
}

export function typeBoundOption(names: Iterable<string>, display: string | undefined, valueType: ValueType): string | undefined {
  return [...names].find((name) => {
    const definition = OPTIONS.find((option) => option.name === name);
    return definition?.valueTypes !== undefined && !appliesTo(definition, "value", display, valueType);
  });
}

function namesFor(subject: OptionSubject, display: string | undefined, valueType: TypeCondition) {
  return OPTIONS.filter((option) => appliesTo(option, subject, display, valueType)).map((option) => option.name);
}

export function literalDisplay(option: ValueOption | undefined): string | undefined {
  const value = option?.value?.kind === "literal" ? option.value.value : undefined;
  return typeof value === "string" ? value : undefined;
}

export interface OptionFact {
  name: string;
  nameSpan: Span;
  span: Span;
  valueSpan?: Span;
  display?: string;
  emptyMap: boolean;
}

export interface OptionCheckSpans {
  required: Span;
  fixedValue?: Span;
}

export function writtenFact(option: ValueOption): OptionFact {
  const display = literalDisplay(option);
  return {
    name: option.name,
    nameSpan: option.nameSpan,
    span: option.span,
    ...(option.value === undefined ? {} : { valueSpan: option.value.span }),
    ...(display === undefined ? {} : { display }),
    emptyMap: option.value?.kind === "map" && option.value.entries.length === 0,
  };
}

export function writtenOptionsError(subject: OptionSubject, entries: readonly OptionEntry[], spans: OptionCheckSpans): ScriptError | undefined {
  const written = writtenOptions(entries);
  const duplicate = written.find((option, index) => written.findIndex((other) => other.name === option.name) < index);
  if (duplicate !== undefined) {
    return scriptError("duplicateOption", { name: duplicate.name }, duplicate.nameSpan);
  }
  const facts = written.map(writtenFact);
  if (written.length === entries.length) {
    return optionFactsError(subject, facts, spans);
  }
  const names = OPTIONS.map((option) => option.name);
  return facts.map((fact) => optionError(fact, subject, names)).find((error) => error !== undefined);
}

export function optionFactsError(subject: OptionSubject, facts: readonly OptionFact[], spans: OptionCheckSpans): ScriptError | undefined {
  const display = facts.find((fact) => fact.name === "display")?.display;
  if (spans.fixedValue !== undefined && subject === "value" && facts.some((fact) => needsControl(fact.name, display))) {
    return scriptError("optionsNeedFixedValue", {}, spans.fixedValue);
  }
  const allowed = namesFor(subject, display, "any");
  const error = facts.map((fact) => optionError(fact, subject, allowed)).find((candidate) => candidate !== undefined);
  if (error !== undefined) {
    return error;
  }
  const missing = OPTIONS.find((option) => option.required?.includes(subject) && !facts.some((fact) => fact.name === option.name));
  return missing === undefined ? undefined : scriptError("optionsRequired", {}, spans.required);
}

function needsControl(name: string, display: string | undefined) {
  const definition = OPTIONS.find((option) => option.name === name);
  const controls: readonly OptionSubject[] = ["checkbox", "number", "choice"];
  return definition !== undefined && !appliesTo(definition, "value", display, "any") && controls.some((subject) => definition.subjects[subject] !== undefined);
}

function appliesTo(option: OptionDefinition, subject: OptionSubject, display: string | undefined, valueType: TypeCondition) {
  const condition = option.subjects[subject];
  const types = option.valueTypes;
  if (condition === "any" || (condition !== undefined && display !== undefined && condition.includes(display))) {
    return subject !== "value" || types === undefined || valueType === undefined || valueType === "any" || types.includes(valueType);
  }
  return subject === "value" && display === undefined && types !== undefined && valueType !== undefined && (valueType === "any" || types.includes(valueType));
}

function optionError(fact: OptionFact, subject: OptionSubject, allowed: readonly string[]): ScriptError | undefined {
  const definition = OPTIONS.find((candidate) => candidate.name === fact.name);
  if (definition === undefined || !allowed.includes(fact.name)) {
    return scriptError("unknownOption", { name: fact.name, options: allowed.join(", ") }, fact.nameSpan);
  }
  if (definition.value !== "switch" && fact.valueSpan === undefined) {
    return scriptError("optionNeedsValue", { name: fact.name }, fact.span);
  }
  if (definition.value === "display" && !SUBJECT_DISPLAYS[subject].includes(fact.display ?? "")) {
    return scriptError("invalidDisplay", { displays: SUBJECT_DISPLAYS[subject].map((display) => sourceLiteral(display)).join(", ") }, fact.span);
  }
  if (fact.name === "options" && fact.emptyMap) {
    return scriptError("noOptions", {}, fact.valueSpan);
  }
  return undefined;
}
