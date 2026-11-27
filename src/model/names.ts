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
