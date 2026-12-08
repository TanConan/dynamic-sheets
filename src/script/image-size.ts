export const IMAGE_FITS = ["contain", "cover", "stretch"] as const;

export type ImageFit = (typeof IMAGE_FITS)[number];

export const DEFAULT_IMAGE_FIT: ImageFit = "contain";

export interface ImageSize {
  readonly width?: number;
  readonly height?: number;
  readonly fit: ImageFit;
}

export function isImageFit(value: unknown): value is ImageFit {
  return (IMAGE_FITS as readonly unknown[]).includes(value);
}
