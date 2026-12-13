import { isBuiltinName } from "@/script/builtins";
import { scriptError, type ScriptError } from "@/script/errors";

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function isValidIdentifier(name: string) {
  return IDENTIFIER.test(name);
}

export function isReservedName(name: string) {
  return name === "true" || name === "false" || isBuiltinName(name);
}

export function identifierProblem(name: string): ScriptError | undefined {
  if (!isValidIdentifier(name)) {
    return scriptError("invalidName", { name });
  }
  return isReservedName(name) ? scriptError("reservedName", { name }) : undefined;
}

export type VariableNameProblem = "required" | "taken" | ScriptError;

export function variableNameProblem(name: string, isTaken: (name: string) => boolean, optional = false): VariableNameProblem | undefined {
  if (name === "") {
    return optional ? undefined : "required";
  }
  return identifierProblem(name) ?? (isTaken(name) ? "taken" : undefined);
}

const FUNCTION_KEYWORDS: ReadonlySet<string> = new Set(["let", "if", "else", "ref", "function"]);

export function functionNameProblem(name: string): ScriptError | undefined {
  return identifierProblem(name) ?? (FUNCTION_KEYWORDS.has(name) ? scriptError("reservedName", { name }) : undefined);
}
