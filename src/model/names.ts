import { isValidIdentifier } from "@/script/identifiers";

export type KeyProblem = "required" | "invalid" | "taken";

export function uniqueName(base: string, takenNames: Iterable<string>) {
  const taken = new Set(takenNames);
  for (let index = 1; ; index++) {
    const candidate = `${base}_${index}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
}

export function copyName(name: string, takenNames: Iterable<string>) {
  const taken = new Set(takenNames);
  if (name === "" || !taken.has(name)) {
    return name;
  }
  const base = name.replace(/_\d+$/, "");
  for (let index = 2; ; index++) {
    const candidate = `${base}_${index}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
}

export function keyProblem(key: string, currentKey: string | undefined, isTaken: (key: string) => boolean): KeyProblem | undefined {
  if (key === currentKey) {
    return undefined;
  }
  if (key === "") {
    return "required";
  }
  if (!isValidIdentifier(key)) {
    return "invalid";
  }
  return isTaken(key) ? "taken" : undefined;
}

export function keyFromName(name: string, prefix: string, takenKeys: Iterable<string>) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return base === "" ? "" : copyName(/^\d/.test(base) ? `${prefix}_${base}` : base, takenKeys);
}
