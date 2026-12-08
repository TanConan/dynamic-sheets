import type { ValueStyle } from "@/script";

export function colorVariableName(key: string) {
  return `--sheet-color-${key}`;
}

export function colorVariable(key: string) {
  return `var(${colorVariableName(key)})`;
}

export function contrastVariableName(key: string) {
  return `--sheet-on-color-${key}`;
}

export function contrastVariable(key: string) {
  return `var(${contrastVariableName(key)})`;
}

export function markerColor(key: string) {
  return `color-mix(in oklch, ${colorVariable(key)} 30%, var(--sheet-paper))`;
}

export function elementStyleProperties(style: ValueStyle, defaultColorKey: string | undefined): Record<string, string> {
  return { ...(defaultColorKey === undefined ? {} : { color: colorVariable(defaultColorKey) }), ...styleProperties(style) };
}

export function styleProperties(style: ValueStyle): Record<string, string> {
  return {
    ...(style.color === undefined ? {} : { color: colorVariable(style.color.key), "--sheet-foreground": colorVariable(style.color.key) }),
    ...(style.background === undefined
      ? {}
      : {
          "--sheet-fill": colorVariable(style.background.key),
          "--sheet-on-fill": contrastVariable(style.background.key),
          "--sheet-marker": markerColor(style.background.key),
        }),
    ...(style.fontSize === undefined ? {} : { fontSize: `${style.fontSize}pt` }),
    ...(style.fontWeight === undefined ? {} : { fontWeight: style.fontWeight === "bold" ? "bold" : "normal" }),
    ...(style.fontStyle === undefined ? {} : { fontStyle: style.fontStyle }),
    ...(style.textAlign === undefined ? {} : { textAlign: style.textAlign, "--text-align": style.textAlign }),
  };
}
