import { builtins } from "@/script/builtins";

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

const reservedNames: ReadonlySet<string> = new Set(["true", "false", ...builtins.keys()]);

export function isValidIdentifier(name: string) {
  return IDENTIFIER.test(name);
}

export function isReservedName(name: string) {
  return reservedNames.has(name);
}
