import { z } from "zod";

import { uniqueName } from "@/model/names";
import { DEFAULT_DISPLAYS, DISPLAYS, type DisplayKind } from "@/script/displays";
import { NO_SEGMENTS } from "@/script/number-range";

const cellIndexSchema = z.int().nonnegative();
const cellCountSchema = z.int().positive();

export const textStyleSchema = z.object({
  fontSize: z.number().positive(),
  fontWeight: z.enum(["regular", "bold"]),
  textAlign: z.enum(["start", "center", "end"]),
});

export const optionSchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1),
  label: z.string(),
});

export const orientationSchema = z.enum(["horizontal", "vertical"]);

const optionsSchema = z.array(optionSchema).refine((options) => new Set(options.map((option) => option.key)).size === options.length, "Duplicate option key");

const baseElementSchema = z.object({
  id: z.string().min(1),
  x: cellIndexSchema,
  y: cellIndexSchema,
  w: cellCountSchema,
  h: cellCountSchema,
  z: z.int(),
});

export const textElementSchema = baseElementSchema.extend({
  type: z.literal("text"),
  content: z.string(),
  style: textStyleSchema,
});

export const labelElementSchema = baseElementSchema.extend({
  type: z.literal("label"),
  content: z.string(),
  for: z.string().nullable(),
  style: textStyleSchema,
});

export const textareaElementSchema = baseElementSchema.extend({
  type: z.literal("textarea"),
  name: z.string(),
  style: textStyleSchema,
});

export const numberElementSchema = baseElementSchema.extend({
  type: z.literal("number"),
  name: z.string(),
  min: z.string(),
  max: z.string(),
  step: z.string(),
  stepButtons: z.boolean(),
  display: z.enum(DISPLAYS.number),
  orientation: orientationSchema,
  segments: z.string(),
  style: textStyleSchema,
});

export const checkboxElementSchema = baseElementSchema.extend({
  type: z.literal("checkbox"),
  name: z.string(),
  display: z.enum(DISPLAYS.checkbox),
});

export const choiceElementSchema = baseElementSchema.extend({
  type: z.literal("choice"),
  name: z.string(),
  options: optionsSchema,
  display: z.enum(DISPLAYS.choice),
  orientation: orientationSchema,
  style: textStyleSchema,
});

export const elementSchema = z.discriminatedUnion("type", [
  textElementSchema,
  labelElementSchema,
  textareaElementSchema,
  numberElementSchema,
  checkboxElementSchema,
  choiceElementSchema,
]);

export type TextStyle = z.infer<typeof textStyleSchema>;
export type Option = z.infer<typeof optionSchema>;
export type Orientation = z.infer<typeof orientationSchema>;
export type SheetElement = z.infer<typeof elementSchema>;
export type ElementType = SheetElement["type"];
export type ElementOfType<Type extends ElementType> = Extract<SheetElement, { type: Type }>;
export type NamedElement = Extract<SheetElement, { name: string }>;
export type ElementPatch = Partial<SheetElement extends infer Element ? (Element extends SheetElement ? Omit<Element, "id" | "type"> : never) : never>;
export type ChoiceElement = ElementOfType<"choice">;
export type OrientedElement = ElementOfType<"choice" | "number">;
export type DisplayElement = Extract<SheetElement, { type: DisplayKind }>;
export type OptionKeyProblem = "required" | "duplicate";
export type InputElement = ElementOfType<"number" | "checkbox" | "choice">;
export type ElementField = "name" | "content" | "min" | "max" | "step" | "segments" | `option:${string}`;

export const elementTypes = ["text", "label", "textarea", "number", "checkbox", "choice"] as const satisfies readonly ElementType[];

export const elementTypeGroups = [
  { kind: "static", types: ["text", "label"] },
  { kind: "fillable", types: ["textarea", "number", "checkbox", "choice"] },
] as const satisfies readonly { kind: string; types: readonly ElementType[] }[];

export const defaultElementSizes: Record<ElementType, { w: number; h: number }> = {
  text: { w: 8, h: 2 },
  label: { w: 6, h: 2 },
  textarea: { w: 12, h: 8 },
  number: { w: 3, h: 2 },
  checkbox: { w: 1, h: 1 },
  choice: { w: 8, h: 2 },
};

const defaultNameBases: Partial<Record<ElementType, string>> = {
  number: "number",
  checkbox: "checkbox",
  choice: "choice",
};

export const labelableTypes = ["textarea", "number", "checkbox", "choice"] as const satisfies readonly ElementType[];

export function isLabelable(element: SheetElement) {
  return (labelableTypes as readonly ElementType[]).includes(element.type);
}

export function isNamedElement(element: SheetElement): element is NamedElement {
  return "name" in element;
}

export function isNameOptional(element: NamedElement) {
  return element.type === "textarea";
}

export function isChoiceElement(element: SheetElement): element is ChoiceElement {
  return element.type === "choice";
}

export function usesOrientation(element: OrientedElement) {
  return element.type === "choice" ? element.display === "radio" : element.display === "progress";
}

export function optionKeyProblem(options: readonly Option[], optionId: string, key: string): OptionKeyProblem | undefined {
  if (key === "") {
    return "required";
  }
  return options.some((option) => option.id !== optionId && option.key === key) ? "duplicate" : undefined;
}

export function optionLabelField(optionId: string): ElementField {
  return `option:${optionId}`;
}

export function cloneElement<Element extends SheetElement>(element: Element): Element {
  return JSON.parse(JSON.stringify(element)) as Element;
}

export function copyElement<Element extends SheetElement>(element: Element): Element {
  const copy: SheetElement = cloneElement(element);
  copy.id = crypto.randomUUID();
  if (isChoiceElement(copy)) {
    copy.options = copy.options.map((option) => ({ ...option, id: crypto.randomUUID() }));
  }
  return copy as Element;
}

export function createOption(key: string, label: string): Option {
  return { id: crypto.randomUUID(), key, label };
}

export function defaultTextStyle(): TextStyle {
  return { fontSize: 10, fontWeight: "regular", textAlign: "start" };
}

export function createElement<Type extends ElementType>(
  type: Type,
  position: { x: number; y: number },
  takenNames: Iterable<string> = [],
): ElementOfType<Type> {
  const base = { id: crypto.randomUUID(), ...position, ...defaultElementSizes[type], z: 0 };
  const nameBase = defaultNameBases[type];
  const name = nameBase === undefined ? "" : uniqueName(nameBase, takenNames);

  const elements: { [Key in ElementType]: () => ElementOfType<Key> } = {
    text: () => ({ ...base, type: "text", content: "", style: defaultTextStyle() }),
    label: () => ({ ...base, type: "label", content: "", for: null, style: defaultTextStyle() }),
    textarea: () => ({ ...base, type: "textarea", name, style: defaultTextStyle() }),
    number: () => ({
      ...base,
      type: "number",
      name,
      min: "0",
      max: "20",
      step: "1",
      stepButtons: false,
      display: DEFAULT_DISPLAYS.number,
      orientation: "horizontal",
      segments: String(NO_SEGMENTS),
      style: { ...defaultTextStyle(), textAlign: "center" },
    }),
    checkbox: () => ({ ...base, type: "checkbox", name, display: DEFAULT_DISPLAYS.checkbox }),
    choice: () => ({ ...base, type: "choice", name, options: [], display: DEFAULT_DISPLAYS.choice, orientation: "vertical", style: defaultTextStyle() }),
  };

  return elements[type]() as ElementOfType<Type>;
}

export function byZ<Element extends Pick<SheetElement, "z">>(elements: readonly Element[]): Element[] {
  return elements.toSorted((a, b) => a.z - b.z);
}

export function topZ(elements: readonly Pick<SheetElement, "z">[]) {
  return elements.reduce((max, element) => Math.max(max, element.z), -1);
}

export function bottomZ(elements: readonly Pick<SheetElement, "z">[]) {
  return elements.reduce((min, element) => Math.min(min, element.z), 0);
}
