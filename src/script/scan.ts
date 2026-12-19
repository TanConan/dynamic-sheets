export function isTagStart(source: string, index: number) {
  const char = source.charAt(index);
  return (char === "$" || char === "@") && source.charAt(index + 1) === "{";
}

export function closingBraceOf(source: string, from: number): number | undefined {
  let depth = 0;
  let index = from;
  while (index < source.length) {
    const char = source.charAt(index);
    if (char === '"') {
      const end = stringEnd(source, index);
      if (end === undefined) {
        return undefined;
      }
      index = end;
      continue;
    }
    if (char === "{") {
      depth++;
    } else if (char === "}") {
      if (depth === 0) {
        return index;
      }
      depth--;
    }
    index++;
  }
  return undefined;
}

export function stringEnd(source: string, start: number): number | undefined {
  let index = start + 1;
  while (index < source.length) {
    const char = source.charAt(index);
    if (char === "\\") {
      index += 2;
      continue;
    }
    if (char === '"') {
      return index + 1;
    }
    if (isTagStart(source, index)) {
      const closing = closingBraceOf(source, index + 2);
      if (closing === undefined) {
        return undefined;
      }
      index = closing + 1;
      continue;
    }
    index++;
  }
  return undefined;
}

export function containsTag(source: string) {
  for (let index = 0; index < source.length; index++) {
    if (source.charAt(index) === "\\") {
      index++;
    } else if (isTagStart(source, index)) {
      return true;
    }
  }
  return false;
}

export const STRING_ESCAPES: Readonly<Record<string, string>> = { n: "\n", t: "\t" };

export function templateTextToStringRaw(text: string): string {
  return convertOutsideTags(text, (char) => (char === "\\" || char === '"' ? `\\${char}` : char), false);
}

export function stringRawToTemplateText(raw: string): string {
  return convertOutsideTags(raw, (char) => char, true);
}

function convertOutsideTags(source: string, convert: (char: string) => string, unescape: boolean): string {
  let result = "";
  let index = 0;
  while (index < source.length) {
    const char = source.charAt(index);
    if (char === "\\" && isTagStart(source, index + 1)) {
      result += source.slice(index, index + 3);
      index += 3;
      continue;
    }
    if (unescape && char === "\\" && index + 1 < source.length) {
      const escaped = source.charAt(index + 1);
      result += STRING_ESCAPES[escaped] ?? escaped;
      index += 2;
      continue;
    }
    if (isTagStart(source, index)) {
      const closing = closingBraceOf(source, index + 2);
      const end = closing === undefined ? source.length : closing + 1;
      result += source.slice(index, end);
      index = end;
      continue;
    }
    result += convert(char);
    index++;
  }
  return result;
}
