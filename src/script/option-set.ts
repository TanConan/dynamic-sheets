import { writtenOptions, type Expression, type OptionEntry, type Span, type ValueOption } from "@/script/ast";
import { failure, scriptError, success, type Result, type ScriptError } from "@/script/errors";
import { evaluateExpression, type Scope } from "@/script/evaluator";
import { literalDisplay, optionFactsError, writtenFact, type OptionCheckSpans, type OptionFact, type OptionSubject } from "@/script/options";
import { entrySpans, evaluateStyle, styleOfValue, type ValueStyle } from "@/script/style";
import { isMapValue, typeOf, type Value } from "@/script/values";

export type SetOption =
  { kind: "written"; option: ValueOption } | { kind: "map"; name: string; value: Value; keySpan: Span; span: Span; valueExpression?: Expression };

export interface OptionSet {
  options: ReadonlyMap<string, SetOption>;
  styles: readonly SetOption[];
}

export function hasOptionMaps(entries: readonly OptionEntry[] = []) {
  return entries.some((entry) => entry.kind === "map");
}

export function writtenOptionSet(entries: readonly OptionEntry[] = []): OptionSet {
  return collect(writtenOptions(entries).map((option): SetOption => ({ kind: "written", option })));
}

export function resolveOptions(entries: readonly OptionEntry[] = [], scope: Scope): Result<OptionSet> {
  const resolved: SetOption[] = [];
  for (const entry of entries) {
    if (entry.kind === "option") {
      resolved.push({ kind: "written", option: entry });
      continue;
    }
    const result = evaluateExpression(entry.expression, scope);
    if (!result.ok) {
      return result;
    }
    if (!isMapValue(result.value)) {
      return failure(scriptError("expectedType", { expected: "map", actual: typeOf(result.value) }, entry.expression.span));
    }
    const literalEntries = entry.expression.kind === "map" ? entry.expression.entries : [];
    for (const [name, value] of result.value) {
      const literal = literalEntries.find((candidate) => candidate.key === name);
      resolved.push(
        literal === undefined
          ? { kind: "map", name, value, keySpan: entry.span, span: entry.span }
          : {
              kind: "map",
              name,
              value,
              keySpan: literal.keySpan,
              span: { start: literal.keySpan.start, end: literal.value.span.end },
              valueExpression: literal.value,
            },
      );
    }
  }
  return success(collect(resolved));
}

export function checkedOptions(entries: readonly OptionEntry[] = [], subject: OptionSubject, spans: OptionCheckSpans, scope: Scope): Result<OptionSet> {
  if (!hasOptionMaps(entries)) {
    return success(writtenOptionSet(entries));
  }
  const resolved = resolveOptions(entries, scope);
  if (!resolved.ok) {
    return resolved;
  }
  const error = optionSetError(resolved.value, subject, spans);
  return error === undefined ? resolved : failure(error);
}

export function optionSetError(set: OptionSet, subject: OptionSubject, spans: OptionCheckSpans): ScriptError | undefined {
  return optionFactsError(subject, [...set.options.values()].map(optionFact), spans);
}

export function optionName(option: SetOption) {
  return option.kind === "written" ? option.option.name : option.name;
}

export function optionSpan(option: SetOption) {
  return option.kind === "written" ? option.option.span : option.span;
}

export function optionValueSpan(option: SetOption) {
  return option.kind === "written" ? (option.option.value?.span ?? option.option.span) : (option.valueExpression?.span ?? option.span);
}

export function optionExpression(option: SetOption): Expression | undefined {
  return option.kind === "written" ? option.option.value : option.valueExpression;
}

export function evaluateOption(option: SetOption, scope: Scope): Result<Value> | undefined {
  if (option.kind === "map") {
    return success(option.value);
  }
  return option.option.value === undefined ? undefined : evaluateExpression(option.option.value, scope);
}

export function displayIn(set: OptionSet): string | undefined {
  const option = set.options.get("display");
  if (option?.kind === "map") {
    return typeof option.value === "string" ? option.value : undefined;
  }
  return literalDisplay(option?.option);
}

export function styleIn(set: OptionSet, scope: Scope): Result<ValueStyle> | undefined {
  if (set.styles.length === 0) {
    return undefined;
  }
  const style: ValueStyle = {};
  for (const option of set.styles) {
    const result = optionStyle(option, scope);
    if (!result.ok) {
      return result;
    }
    Object.assign(style, result.value);
  }
  return success(style);
}

function optionStyle(option: SetOption, scope: Scope): Result<ValueStyle> {
  if (option.kind === "written") {
    return option.option.value === undefined ? success({}) : evaluateStyle(option.option.value, scope, "value");
  }
  const spans = option.valueExpression === undefined ? undefined : entrySpans(option.valueExpression);
  return styleOfValue(option.value, "value", optionValueSpan(option), spans);
}

function collect(options: readonly SetOption[]): OptionSet {
  return {
    options: new Map(options.map((option) => [optionName(option), option])),
    styles: options.filter((option) => optionName(option) === "style"),
  };
}

function optionFact(option: SetOption): OptionFact {
  if (option.kind === "written") {
    return writtenFact(option.option);
  }
  return {
    name: option.name,
    nameSpan: option.keySpan,
    span: option.span,
    valueSpan: optionValueSpan(option),
    ...(typeof option.value === "string" ? { display: option.value } : {}),
    emptyMap: isMapValue(option.value) && option.value.size === 0,
  };
}
