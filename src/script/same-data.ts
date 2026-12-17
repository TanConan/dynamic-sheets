export function sameData(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => sameData(item, b[index]));
  }
  if (a instanceof Map || b instanceof Map) {
    return a instanceof Map && b instanceof Map && a.size === b.size && [...a].every(([key, value]) => b.has(key) && sameData(value, b.get(key)));
  }
  const aEntries = definedEntries(a);
  const bRecord = b as Record<string, unknown>;
  return aEntries.length === definedEntries(b).length && aEntries.every(([key, value]) => sameData(value, bRecord[key]));
}

function definedEntries(record: object) {
  return Object.entries(record).filter(([, value]) => value !== undefined);
}
