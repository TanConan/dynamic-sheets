export function uniqueName(base: string, takenNames: Iterable<string>) {
  const taken = new Set(takenNames);
  for (let index = 1; ; index++) {
    const candidate = `${base}_${index}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
}
