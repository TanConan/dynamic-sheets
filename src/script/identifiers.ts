import { builtins } from "@/script/builtins";

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function isValidIdentifier(name: string) {
  return IDENTIFIER.test(name);
}

export function isReservedName(name: string) {
  return name === "true" || name === "false" || builtins.has(name);
}
