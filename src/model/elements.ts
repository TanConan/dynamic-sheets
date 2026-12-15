import { z } from "zod";

import { uniqueName } from "@/model/names";
import type { ThemeColorKey } from "@/model/sheet-colors";
import { DEFAULT_DISPLAYS, DISPLAYS, type DisplayKind } from "@/script/displays";
import { DEFAULT_IMAGE_FIT, IMAGE_FITS } from "@/script/image-size";
import { NO_SEGMENTS } from "@/script/number-range";
import { withMapEntry } from "@/script/map-literal";
import type { FontStyle, FontWeight, TextAlign } from "@/script/style";

const cellIndexSchema = z.int().nonnegative();
const cellCountSchema = z.int().positive();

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
  style: z.string(),
  visibleWhen: z.string().default(""),
  group: z.string().min(1).nullable().default(null),
});

export const textElementSchema = baseElementSchema.extend({
  type: z.literal("text"),
  content: z.string(),
});

export const labelElementSchema = baseElementSchema.extend({
  type: z.literal("label"),
  content: z.string(),
  for: z.string().nullable(),
});

const enabledWhenSchema = z.string().default("");

export const textareaElementSchema = baseElementSchema.extend({
  type: z.literal("textarea"),
  name: z.string(),
  enabledWhen: enabledWhenSchema,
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
  decimals: z.string(),
  sign: z.boolean(),
  grouping: z.boolean(),
  unit: z.string(),
  enabledWhen: enabledWhenSchema,
});

export const checkboxElementSchema = baseElementSchema.extend({
  type: z.literal("checkbox"),
  name: z.string(),
  display: z.enum(DISPLAYS.checkbox),
  enabledWhen: enabledWhenSchema,
});

export const choiceElementSchema = baseElementSchema.extend({
  type: z.literal("choice"),
  name: z.string(),
  options: optionsSchema,
  display: z.enum(DISPLAYS.choice),
  orientation: orientationSchema,
  enabledWhen: enabledWhenSchema,
});

export const imageElementSchema = baseElementSchema.extend({
  type: z.literal("image"),
  source: z.string(),
  fit: z.enum(IMAGE_FITS),
});

export const buttonElementSchema = baseElementSchema.extend({
  type: z.literal("button"),
  label: z.string(),
  function: z.string(),
  arguments: z.record(z.string(), z.string()).default({}),
  enabledWhen: enabledWhenSchema,
  confirmation: z.string().default(""),
});

export const elementSchema = z.discriminatedUnion("type", [
  textElementSchema,
  labelElementSchema,
  textareaElementSchema,
  numberElementSchema,
  checkboxElementSchema,
  choiceElementSchema,
  imageElementSchema,
  buttonElementSchema,
]);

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
export type FillableElement = Extract<SheetElement, { enabledWhen: string }>;
export type ButtonElement = ElementOfType<"button">;
export type ElementField =
  | "name"
  | "content"
  | "min"
  | "max"
  | "step"
  | "segments"
  | "decimals"
  | "unit"
  | "style"
  | "source"
  | "visibleWhen"
  | "group"
  | "enabledWhen"
  | "label"
  | "function"
  | "confirmation"
  | `option:${string}`
  | `argument:${string}`;

export const ELEMENT_DIALOG_TABS = ["content", "variable", "button", "options", "image", "style", "layout"] as const;

export type ElementDialogTab = (typeof ELEMENT_DIALOG_TABS)[number];

export interface ElementStyleDefaults {
  fontSize: number;
  fontWeight: FontWeight;
  fontStyle: FontStyle;
  textAlign: TextAlign;
}

export const elementTypes = ["text", "label", "image", "textarea", "number", "checkbox", "choice", "button"] as const satisfies readonly ElementType[];

export const elementTypeGroups = [
  { kind: "static", types: ["text", "label", "image"] },
  { kind: "fillable", types: ["textarea", "number", "checkbox", "choice", "button"] },
] as const satisfies readonly { kind: string; types: readonly ElementType[] }[];

export const defaultElementSizes: Record<ElementType, { w: number; h: number }> = {
  text: { w: 8, h: 2 },
  label: { w: 6, h: 2 },
  textarea: { w: 12, h: 8 },
  number: { w: 3, h: 2 },
  checkbox: { w: 1, h: 1 },
  choice: { w: 8, h: 2 },
  image: { w: 10, h: 10 },
  button: { w: 6, h: 2 },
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

export function isFillableElement(element: SheetElement): element is FillableElement {
  return "enabledWhen" in element;
}

export const ARGUMENT_FIELD_PREFIX = "argument:";

export function argumentParameterOf(field: ElementField): string | undefined {
  return field.startsWith(ARGUMENT_FIELD_PREFIX) ? field.slice(ARGUMENT_FIELD_PREFIX.length) : undefined;
}

export function argumentField(parameter: string): ElementField {
  return `argument:${parameter}`;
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

export function elementDialogTabs(type: ElementType): ElementDialogTab[] {
  if (type === "image") {
    return ["image", "layout"];
  }
  if (type === "button") {
    return ["button", "style", "layout"];
  }
  const own: ElementDialogTab[] = type === "text" || type === "label" ? ["content"] : type === "choice" ? ["variable", "options"] : ["variable"];
  return [...own, "style", "layout"];
}

export function elementDialogTabOf(field: ElementField, type: ElementType): ElementDialogTab {
  if (field === "content" || field === "style") {
    return field;
  }
  if (field === "enabledWhen") {
    return elementDialogTabs(type)[0] ?? "layout";
  }
  if (field === "label" || field === "function" || field === "confirmation" || argumentParameterOf(field) !== undefined) {
    return "button";
  }
  if (field === "source") {
    return "image";
  }
  if (field === "visibleWhen" || field === "group") {
    return "layout";
  }
  return field.startsWith("option:") ? "options" : "variable";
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

export function styleSource(style: { [Name in keyof ElementStyleDefaults]?: ElementStyleDefaults[Name] | undefined }): string {
  return Object.entries(style).reduce((source, [name, value]) => withMapEntry(source, name, value), "");
}

export function elementStyleDefaults(type: ElementType): ElementStyleDefaults {
  return { fontSize: 10, fontWeight: "regular", fontStyle: "normal", textAlign: type === "number" ? "center" : "start" };
}

export function defaultBackgroundKey(type: ElementType): ThemeColorKey | undefined {
  return type === "checkbox" || type === "choice" || type === "number" || type === "button" ? "primary" : undefined;
}

export function defaultColorKey(type: ElementType): ThemeColorKey | undefined {
  if (type === "checkbox" || type === "button") {
    return undefined;
  }
  return type === "choice" || type === "number" ? "primary" : "ink";
}

export function createElement<Type extends ElementType>(
  type: Type,
  position: { x: number; y: number },
  takenNames: Iterable<string> = [],
  buttonLabel = "",
): ElementOfType<Type> {
  const base = { id: crypto.randomUUID(), ...position, ...defaultElementSizes[type], z: 0, style: "", visibleWhen: "", group: null };
  const nameBase = defaultNameBases[type];
  const name = nameBase === undefined ? "" : uniqueName(nameBase, takenNames);

  const elements: { [Key in ElementType]: () => ElementOfType<Key> } = {
    text: () => ({ ...base, type: "text", content: "" }),
    label: () => ({ ...base, type: "label", content: "", for: null }),
    textarea: () => ({ ...base, type: "textarea", name, enabledWhen: "" }),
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
      decimals: "",
      sign: false,
      grouping: false,
      unit: "",
      enabledWhen: "",
    }),
    checkbox: () => ({ ...base, type: "checkbox", name, display: DEFAULT_DISPLAYS.checkbox, enabledWhen: "" }),
    choice: () => ({ ...base, type: "choice", name, options: [], display: DEFAULT_DISPLAYS.choice, orientation: "vertical", enabledWhen: "" }),
    image: () => ({ ...base, type: "image", source: "", fit: DEFAULT_IMAGE_FIT }),
    button: () => ({ ...base, type: "button", label: buttonLabel, function: "", arguments: {}, enabledWhen: "", confirmation: "" }),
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
