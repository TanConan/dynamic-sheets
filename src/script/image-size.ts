export const IMAGE_FITS = ["contain", "cover", "stretch"] as const;

export type ImageFit = (typeof IMAGE_FITS)[number];

export const DEFAULT_IMAGE_FIT: ImageFit = "contain";

export const IMAGE_VERTICAL_ALIGNS = ["bottom", "center", "top"] as const;

export type ImageVerticalAlign = (typeof IMAGE_VERTICAL_ALIGNS)[number];

export const DEFAULT_IMAGE_VERTICAL_ALIGN: ImageVerticalAlign = "center";

export const IMAGE_KEYWORD_OPTIONS = { fit: IMAGE_FITS, verticalAlign: IMAGE_VERTICAL_ALIGNS } as const;

export type ImageKeywordOption = keyof typeof IMAGE_KEYWORD_OPTIONS;

export interface ImageSize {
  readonly width?: number;
  readonly height?: number;
  readonly fit: ImageFit;
  readonly verticalAlign: ImageVerticalAlign;
}

export function isImageKeywordOption(name: string): name is ImageKeywordOption {
  return Object.hasOwn(IMAGE_KEYWORD_OPTIONS, name);
}

export function isImageKeyword<Name extends ImageKeywordOption>(name: Name, value: unknown): value is (typeof IMAGE_KEYWORD_OPTIONS)[Name][number] {
  return (IMAGE_KEYWORD_OPTIONS[name] as readonly unknown[]).includes(value);
}
