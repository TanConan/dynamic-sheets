export const DISPLAYS = {
  checkbox: ["square", "circle"],
  choice: ["dropdown", "radio", "segment"],
} as const satisfies Record<string, readonly string[]>;

export type DisplayKind = keyof typeof DISPLAYS;

export type Display<Kind extends DisplayKind = DisplayKind> = (typeof DISPLAYS)[Kind][number];

export const DEFAULT_DISPLAYS: { [Kind in DisplayKind]: Display<Kind> } = {
  checkbox: "square",
  choice: "dropdown",
};

export function isDisplayOf<Kind extends DisplayKind>(kind: Kind, value: unknown): value is Display<Kind> {
  return (DISPLAYS[kind] as readonly unknown[]).includes(value);
}
