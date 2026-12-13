import { formatValue, type Value } from "@/script/values";

export type Builtin = { arity: "unary"; evaluate: (value: number) => Value } | { arity: "variadic"; evaluate: (values: number[]) => Value };

const unary = (evaluate: (value: number) => Value): Builtin => ({ arity: "unary", evaluate });
const variadic = (evaluate: (values: number[]) => Value): Builtin => ({ arity: "variadic", evaluate });

export const builtins: ReadonlyMap<string, Builtin> = new Map([
  ["floor", unary(Math.floor)],
  ["ceil", unary(Math.ceil)],
  ["round", unary(Math.round)],
  ["abs", unary(Math.abs)],
  ["signed", unary(formatSigned)],
  ["min", variadic((values) => Math.min(...values))],
  ["max", variadic((values) => Math.max(...values))],
]);

function formatSigned(value: number) {
  const formatted = formatValue(value);
  return formatted.startsWith("-") ? formatted : `+${formatted}`;
}

export const RANDOM_FUNCTION = "random";

export function isBuiltinName(name: string) {
  return builtins.has(name) || name === RANDOM_FUNCTION;
}
