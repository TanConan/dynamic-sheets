import { z } from "zod";

import { contrastRatio, invertLightness } from "@/model/color";
import { copyName, keyProblem, type KeyProblem } from "@/model/names";
import { isValidIdentifier } from "@/script/identifiers";

export const THEME_COLOR_KEYS = ["primary", "accent", "paper", "ink", "border"] as const;

export type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number];

export const hexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);

export const colorValueSchema = z.object({
  light: hexColorSchema,
  dark: hexColorSchema.optional(),
});

export const sheetColorSchema = z.object({
  key: z.string().refine(isValidIdentifier),
  light: hexColorSchema,
  dark: hexColorSchema.optional(),
});

export type ColorValue = z.infer<typeof colorValueSchema>;
export type SheetColor = z.infer<typeof sheetColorSchema>;

export const NEW_COLOR_KEY = "color";
export const NEW_COLOR_LIGHT = "#9ca3af";

const THEME_DEFAULTS: Record<ThemeColorKey, string> = {
  primary: "#4f46e5",
  accent: "#db2777",
  paper: "#ffffff",
  ink: "#1e293b",
  border: "#cbd5e1",
};

const STANDARD_COLORS: readonly (readonly [string, string])[] = [
  ["red", "#ef4444"],
  ["orange", "#f97316"],
  ["amber", "#f59e0b"],
  ["yellow", "#eab308"],
  ["lime", "#84cc16"],
  ["green", "#22c55e"],
  ["teal", "#14b8a6"],
  ["cyan", "#06b6d4"],
  ["blue", "#3b82f6"],
  ["indigo", "#6366f1"],
  ["purple", "#a855f7"],
  ["pink", "#ec4899"],
  ["brown", "#92400e"],
  ["gray", "#6b7280"],
  ["black", "#000000"],
  ["white", "#ffffff"],
];

export function isThemeColorKey(key: string): key is ThemeColorKey {
  return (THEME_COLOR_KEYS as readonly string[]).includes(key);
}

export function themeColorDefault(key: ThemeColorKey): SheetColor {
  return { key, light: THEME_DEFAULTS[key] };
}

export function withThemeColors(colors: readonly SheetColor[]): SheetColor[] {
  const missing = THEME_COLOR_KEYS.filter((key) => !colors.some((color) => color.key === key)).map(themeColorDefault);
  return [...missing, ...colors];
}

export function defaultColors(): SheetColor[] {
  return [
    ...THEME_COLOR_KEYS.map((key) => ({ key, light: THEME_DEFAULTS[key] })),
    ...STANDARD_COLORS.map(([key, value]) => ({ key, light: value, dark: value })),
  ];
}

export function colorValue({ light, dark }: ColorValue): ColorValue {
  return dark === undefined ? { light } : { light, dark };
}

export function sheetColor(key: string, value: ColorValue): SheetColor {
  return { key, ...colorValue(value) };
}

export function automaticDark(light: string) {
  return `oklch(from ${light} calc(1 - l) c h)`;
}

export function darkColor(color: ColorValue) {
  return color.dark ?? automaticDark(color.light);
}

export function renderedHex(color: ColorValue, dark: boolean) {
  return dark ? (color.dark ?? invertLightness(color.light)) : color.light;
}

export type ContrastColorKey = "paper" | "ink";

export function contrastColorKey(fill: string, paper: string, ink: string): ContrastColorKey {
  return contrastRatio(fill, paper) >= contrastRatio(fill, ink) ? "paper" : "ink";
}

export function themeColors(colors: readonly SheetColor[]): SheetColor[] {
  return THEME_COLOR_KEYS.flatMap((key) => colors.filter((color) => color.key === key));
}

export function customColors(colors: readonly SheetColor[]): SheetColor[] {
  return colors.filter((color) => !isThemeColorKey(color.key));
}

export function newColorKey(colors: readonly SheetColor[]) {
  return copyName(
    NEW_COLOR_KEY,
    colors.map((color) => color.key),
  );
}

export function colorKeyProblem(colors: readonly SheetColor[], key: string, currentKey?: string): KeyProblem | undefined {
  return keyProblem(key, currentKey, (taken) => colors.some((color) => color.key === taken) || isThemeColorKey(taken));
}
