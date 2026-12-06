import type { Span, ValueOption } from "@/script/ast";
import { DISPLAYS, VALUE_DISPLAYS } from "@/script/displays";
import { scriptError, type ScriptError } from "@/script/errors";
import { sourceLiteral } from "@/script/values";

export type InlineControlKind = "checkbox" | "number" | "choice";

export type OptionSubject = InlineControlKind | "value";

type OptionValue = "expression" | "switch" | "display";

type DisplayCondition = "any" | readonly string[];

interface OptionDefinition {
  name: string;
  value: OptionValue;
  subjects: Partial<Record<OptionSubject, DisplayCondition>>;
  required?: readonly OptionSubject[];
}

const EVERY_SUBJECT = { checkbox: "any", number: "any", choice: "any", value: "any" } as const;
const PROGRESS = ["progress"] as const;

export const OPTIONS: readonly OptionDefinition[] = [
  { name: "display", value: "display", subjects: EVERY_SUBJECT },
  { name: "min", value: "expression", subjects: { number: "any", value: PROGRESS } },
  { name: "max", value: "expression", subjects: { number: "any", value: PROGRESS } },
  { name: "step", value: "expression", subjects: { number: "any" } },
  { name: "buttons", value: "switch", subjects: { number: "any" } },
  { name: "width", value: "expression", subjects: { number: PROGRESS, value: PROGRESS } },
  { name: "segments", value: "expression", subjects: { number: PROGRESS, value: PROGRESS } },
  { name: "options", value: "expression", subjects: { choice: "any" }, required: ["choice"] },
  { name: "style", value: "expression", subjects: EVERY_SUBJECT },
];

export const SUBJECT_DISPLAYS: Record<OptionSubject, readonly string[]> = {
  checkbox: DISPLAYS.checkbox,
  number: DISPLAYS.number,
  choice: DISPLAYS.choice,
  value: [...VALUE_DISPLAYS.boolean, ...VALUE_DISPLAYS.number],
};

export function optionNames(subject: OptionSubject, display: string | undefined): string[] {
  return OPTIONS.filter((option) => appliesTo(option, subject, display)).map((option) => option.name);
}

export function optionNamed(options: readonly ValueOption[], name: string) {
  return options.find((option) => option.name === name);
}

export function literalDisplay(option: ValueOption | undefined): string | undefined {
  const value = option?.value?.kind === "literal" ? option.value.value : undefined;
  return typeof value === "string" ? value : undefined;
}

export function needsControl(name: string, display: string | undefined) {
  const definition = OPTIONS.find((option) => option.name === name);
  const controls: readonly OptionSubject[] = ["checkbox", "number", "choice"];
  return definition !== undefined && !appliesTo(definition, "value", display) && controls.some((subject) => definition.subjects[subject] !== undefined);
}

export function validateOptions(subject: OptionSubject, options: readonly ValueOption[], requiredSpan: Span): ScriptError | undefined {
  const display = literalDisplay(optionNamed(options, "display"));
  const allowed = optionNames(subject, display);
  const seen = new Set<string>();
  for (const option of options) {
    if (seen.has(option.name)) {
      return scriptError("duplicateOption", { name: option.name }, option.nameSpan);
    }
    seen.add(option.name);
    const error = optionError(option, subject, allowed);
    if (error !== undefined) {
      return error;
    }
  }
  const missing = OPTIONS.find((option) => option.required?.includes(subject) && !seen.has(option.name));
  return missing === undefined ? undefined : scriptError("optionsRequired", {}, requiredSpan);
}

function appliesTo(option: OptionDefinition, subject: OptionSubject, display: string | undefined) {
  const condition = option.subjects[subject];
  return condition === "any" || (condition !== undefined && display !== undefined && condition.includes(display));
}

function optionError(option: ValueOption, subject: OptionSubject, allowed: readonly string[]): ScriptError | undefined {
  const definition = OPTIONS.find((candidate) => candidate.name === option.name);
  if (definition === undefined || !allowed.includes(option.name)) {
    return scriptError("unknownOption", { name: option.name, options: allowed.join(", ") }, option.nameSpan);
  }
  if (definition.value !== "switch" && option.value === undefined) {
    return scriptError("optionNeedsValue", { name: option.name }, option.span);
  }
  if (definition.value === "display" && !SUBJECT_DISPLAYS[subject].includes(literalDisplay(option) ?? "")) {
    return scriptError("invalidDisplay", { displays: SUBJECT_DISPLAYS[subject].map((display) => sourceLiteral(display)).join(", ") }, option.span);
  }
  if (option.name === "options" && option.value?.kind === "map" && option.value.entries.length === 0) {
    return scriptError("noOptions", {}, option.value.span);
  }
  return undefined;
}
