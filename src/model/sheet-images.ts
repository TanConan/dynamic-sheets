import { z } from "zod";

import { fileIdSchema } from "@/model/files";
import { copyName } from "@/model/names";
import { isValidIdentifier } from "@/script/identifiers";

export const MAX_IMAGE_BYTES = 1024 * 1024;
export const MAX_IMAGE_EDGE = 2048;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif", "image/svg+xml"] as const;

const FALLBACK_IMAGE_KEY = "image";
const FILE_EXTENSION = /\.(png|jpe?g|webp|gif|avif|svg)$/i;

export const imageSourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("file"), file: fileIdSchema }),
  z.object({ kind: z.literal("link"), url: z.string().refine(isImageUrl) }),
]);

export const imageContentSchema = z.object({
  source: imageSourceSchema,
  description: z.string(),
});

export const sheetImageSchema = imageContentSchema.extend({
  key: z.string().refine(isValidIdentifier),
});

export type ImageSource = z.infer<typeof imageSourceSchema>;
export type ImageContent = z.infer<typeof imageContentSchema>;
export type SheetImage = z.infer<typeof sheetImageSchema>;
export type ImageKeyProblem = "required" | "invalid" | "taken";
export type ImageUrlProblem = "required" | "invalid" | "notHttps";
export type ImageInsertSource = { kind: "file"; file: File } | { kind: "link"; url: string };

export function isImageUrl(url: string) {
  return imageUrlProblem(url) === undefined;
}

export function imageUrlProblem(url: string): ImageUrlProblem | undefined {
  if (url.trim() === "") {
    return "required";
  }
  if (!URL.canParse(url)) {
    return "invalid";
  }
  return new URL(url).protocol === "https:" ? undefined : "notHttps";
}

export function imageLinkIn(text: string): string | undefined {
  const trimmed = text.trim();
  if (/\s/.test(trimmed) || !isImageUrl(trimmed)) {
    return undefined;
  }
  return FILE_EXTENSION.test(new URL(trimmed).pathname) ? trimmed : undefined;
}

export function insertSourcesOf(data: Pick<DataTransfer, "files" | "getData"> | null): ImageInsertSource[] {
  const files = [...(data?.files ?? [])];
  if (files.length > 0) {
    return files.map((file) => ({ kind: "file", file }));
  }
  const link = imageLinkIn(data?.getData("text/uri-list") || data?.getData("text/plain") || "");
  return link === undefined ? [] : [{ kind: "link", url: link }];
}

export function isImageType(type: string) {
  return (IMAGE_TYPES as readonly string[]).includes(type);
}

export function imageKeyFromName(name: string, takenKeys: Iterable<string>) {
  const base = name
    .replace(FILE_EXTENSION, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (base === "") {
    return "";
  }
  return copyName(/^\d/.test(base) ? `${FALLBACK_IMAGE_KEY}_${base}` : base, takenKeys);
}

export function imageKeyFromUrl(url: string, takenKeys: Iterable<string>) {
  if (!URL.canParse(url)) {
    return "";
  }
  const fileName = decodeURIComponent(new URL(url).pathname.split("/").at(-1) ?? "");
  return imageKeyFromName(fileName, takenKeys);
}

export function imageKeyProblem(images: readonly SheetImage[], key: string, currentKey?: string): ImageKeyProblem | undefined {
  if (key === currentKey) {
    return undefined;
  }
  if (key === "") {
    return "required";
  }
  if (!isValidIdentifier(key)) {
    return "invalid";
  }
  return images.some((image) => image.key === key) ? "taken" : undefined;
}

export function imageHost(url: string) {
  return URL.canParse(url) ? new URL(url).host : url;
}

const CSS_PIXEL_MM = 25.4 / 96;

export function elementSizeOfImage(size: { width: number; height: number }, cellSize: number, available: { w: number; h: number }) {
  const w = (size.width * CSS_PIXEL_MM) / cellSize;
  const h = (size.height * CSS_PIXEL_MM) / cellSize;
  const scale = Math.min(1, available.w / w, available.h / h);
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

export function fittedSize(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
