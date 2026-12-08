import { isAnimatedImage } from "@/model/image-animation";
import { iconSvg, isSvgDocument, svgBlob } from "@/model/sheet-icons";
import { fittedSize, isImageType, MAX_IMAGE_BYTES, MAX_IMAGE_EDGE } from "@/model/sheet-images";

export type ImageFileProblem = "unsupported" | "invalid" | "tooLarge" | "animatedTooLarge";

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
}

type PreparedResult = PreparedImage | { problem: ImageFileProblem };

const SVG_TYPE = "image/svg+xml";
const QUALITIES = [0.9, 0.8, 0.7, 0.6, 0.5];
const SCALE_STEPS = 4;
const SCALE_FACTOR = 0.75;
const TYPES_BY_EXTENSION: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  svg: SVG_TYPE,
};

export async function prepareImageFile(file: File): Promise<PreparedResult> {
  const type = file.type || (TYPES_BY_EXTENSION[file.name.split(".").at(-1)?.toLowerCase() ?? ""] ?? "");
  if (!isImageType(type)) {
    return { problem: "unsupported" };
  }
  if (file.size > MAX_IMAGE_BYTES && type === SVG_TYPE) {
    return { problem: "tooLarge" };
  }
  return type === SVG_TYPE ? prepareSvg(file) : prepareRaster(file, type);
}

async function prepareSvg(file: File): Promise<PreparedResult> {
  const svg = iconSvg(await file.text());
  if (!isSvgDocument(svg)) {
    return { problem: "invalid" };
  }
  const blob = svgBlob(svg);
  const size = await measure(blob);
  return size === undefined ? { problem: "invalid" } : { blob, ...size };
}

async function prepareRaster(file: File, type: string): Promise<PreparedResult> {
  const bitmap = await createImageBitmap(file).catch(() => undefined);
  if (bitmap === undefined) {
    return { problem: "invalid" };
  }
  const { width, height } = bitmap;
  if (Math.max(width, height) <= MAX_IMAGE_EDGE && file.size <= MAX_IMAGE_BYTES) {
    bitmap.close();
    return { blob: new Blob([await file.arrayBuffer()], { type }), width, height };
  }
  if (isAnimatedImage(new Uint8Array(await file.arrayBuffer()), type)) {
    bitmap.close();
    return { problem: "animatedTooLarge" };
  }
  const reencoded = await reencode(bitmap, type);
  bitmap.close();
  return reencoded ?? { problem: "tooLarge" };
}

async function reencode(bitmap: ImageBitmap, sourceType: string): Promise<PreparedImage | undefined> {
  let size = fittedSize(bitmap.width, bitmap.height, MAX_IMAGE_EDGE);
  for (let step = 0; step < SCALE_STEPS; step++) {
    const canvas = new OffscreenCanvas(size.width, size.height);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, size.width, size.height);
    for (const quality of QUALITIES) {
      const blob = await encode(canvas, sourceType, quality);
      if (blob.size <= MAX_IMAGE_BYTES) {
        return { blob, ...size };
      }
      if (blob.type === "image/png") {
        break;
      }
    }
    size = fittedSize(size.width, size.height, Math.floor(Math.max(size.width, size.height) * SCALE_FACTOR));
  }
  return undefined;
}

async function encode(canvas: OffscreenCanvas, sourceType: string, quality: number) {
  const webp = await canvas.convertToBlob({ type: "image/webp", quality });
  if (webp.type === "image/webp") {
    return webp;
  }
  return canvas.convertToBlob({ type: sourceType === "image/jpeg" ? "image/jpeg" : "image/png", quality });
}

function measure(blob: Blob): Promise<{ width: number; height: number } | undefined> {
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.src = url;
  return image
    .decode()
    .then(() => ({ width: image.naturalWidth, height: image.naturalHeight }))
    .catch(() => undefined)
    .finally(() => URL.revokeObjectURL(url));
}
