export const DISPLAYS = {
  checkbox: ["square-checkmark", "square", "circle-checkmark", "circle"],
  choice: ["dropdown", "radio", "segment"],
  number: ["dropdown", "progress"],
  shape: ["rectangle", "ellipse", "line"],
} as const satisfies Record<string, readonly string[]>;

export type DisplayKind = keyof typeof DISPLAYS;

export const TAG_DISPLAY = "tag";

export const VALUE_DISPLAYS = {
  boolean: DISPLAYS.checkbox,
  number: ["progress", TAG_DISPLAY],
  string: [TAG_DISPLAY],
} as const satisfies Record<string, readonly string[]>;

export type ValueDisplay = (typeof VALUE_DISPLAYS)[keyof typeof VALUE_DISPLAYS][number];

export type Display<Kind extends DisplayKind = DisplayKind> = (typeof DISPLAYS)[Kind][number];

export const DEFAULT_DISPLAYS: { [Kind in DisplayKind]: Display<Kind> } = {
  checkbox: "square-checkmark",
  choice: "dropdown",
  number: "dropdown",
  shape: "rectangle",
};

export function isDisplayOf<Kind extends DisplayKind>(kind: Kind, value: unknown): value is Display<Kind> {
  return (DISPLAYS[kind] as readonly unknown[]).includes(value);
}
