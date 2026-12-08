import { z } from "zod";

import { BUILT_IN_ICONS, isBuiltInIconKey } from "@/model/built-in-icons";
import { fileIdSchema } from "@/model/files";
import { copyName } from "@/model/names";
import { isValidIdentifier } from "@/script/identifiers";

export const MAX_ICON_BYTES = 100 * 1024;

const SVG_DOCUMENT = /^\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?\s*>\s*)*<svg[\s>][\s\S]*<\/svg>\s*$/i;

const FALLBACK_ICON_KEY = "icon";

export function svgBytes(svg: string) {
  return new TextEncoder().encode(svg).length;
}

export type IconFileProblem = "invalid" | "tooLarge";

export function iconFileProblem(svg: string): IconFileProblem | undefined {
  if (svgBytes(svg) > MAX_ICON_BYTES) {
    return "tooLarge";
  }
  return isSvgDocument(svg) ? undefined : "invalid";
}

export function isSvgDocument(svg: string) {
  return SVG_DOCUMENT.test(svg);
}

export const iconContentSchema = z.object({
  file: fileIdSchema,
});

export const sheetIconSchema = z.object({
  key: z.string().refine(isValidIdentifier),
  file: fileIdSchema,
});

export type IconContent = z.infer<typeof iconContentSchema>;
export type SheetIcon = z.infer<typeof sheetIconSchema>;

export function iconSvg(text: string) {
  return text.replace(/^﻿/, "").trim();
}

export function iconKeys(icons: readonly SheetIcon[]) {
  return [...BUILT_IN_ICONS.map((icon) => icon.key), ...icons.map((icon) => icon.key)];
}

export function iconKeyFromFileName(fileName: string, takenKeys: Iterable<string>) {
  const base = fileName
    .replace(/\.svg$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const key = base === "" ? FALLBACK_ICON_KEY : /^\d/.test(base) ? `${FALLBACK_ICON_KEY}_${base}` : base;
  return copyName(key, takenKeys);
}

export type IconKeyProblem = "required" | "invalid" | "taken" | "builtIn";

export function iconKeyProblem(icons: readonly SheetIcon[], key: string, currentKey?: string): IconKeyProblem | undefined {
  if (key === currentKey) {
    return undefined;
  }
  if (key === "") {
    return "required";
  }
  if (!isValidIdentifier(key)) {
    return "invalid";
  }
  if (isBuiltInIconKey(key)) {
    return "builtIn";
  }
  return icons.some((icon) => icon.key === key) ? "taken" : undefined;
}

const SVG_ROOT_WITHOUT_NAMESPACE = /<svg(?![^>]*\sxmlns\s*=)(?=[\s>/])/i;

export function svgDocument(svg: string) {
  return svg.replace(SVG_ROOT_WITHOUT_NAMESPACE, '<svg xmlns="http://www.w3.org/2000/svg"');
}

export function svgBlob(svg: string) {
  return new Blob([svgDocument(svg)], { type: "image/svg+xml" });
}

export function iconMaskImage(svg: string) {
  return `url("data:image/svg+xml,${encodeURIComponent(svgDocument(svg))}")`;
}

export function maskImageOfUrl(url: string) {
  return `url("${url}")`;
}
