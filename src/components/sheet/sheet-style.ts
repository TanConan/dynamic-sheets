import type { ValueStyle } from "@/script";

export function colorVariableName(key: string) {
  return `--sheet-color-${key}`;
}

export function colorVariable(key: string) {
  return `var(${colorVariableName(key)})`;
}

export function elementStyleProperties(style: ValueStyle, defaultColorKey: string): Record<string, string> {
  return { color: colorVariable(defaultColorKey), ...styleProperties(style) };
}

export function styleProperties(style: ValueStyle): Record<string, string> {
  const color = style.color === undefined ? undefined : colorVariable(style.color.key);
  return {
    ...(color === undefined ? {} : { color, "--sheet-main": color }),
    ...(style.fontSize === undefined ? {} : { fontSize: `${style.fontSize}pt` }),
    ...(style.fontWeight === undefined ? {} : { fontWeight: style.fontWeight === "bold" ? "bold" : "normal" }),
    ...(style.textAlign === undefined ? {} : { textAlign: style.textAlign, "--text-align": style.textAlign }),
  };
}
