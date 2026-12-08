import { describe, expect, it } from "vitest";

import { isAnimatedImage } from "@/model/image-animation";

function bytes(...parts: (string | number[])[]) {
  return new Uint8Array(parts.flatMap((part) => (typeof part === "string" ? [...part].map((character) => character.charCodeAt(0)) : part)));
}

function uint32(value: number) {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function uint32LittleEndian(value: number) {
  return uint32(value).reverse();
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function pngChunk(type: string, length = 0) {
  return [...uint32(length), ...bytes(type), ...Array<number>(length).fill(0), 0, 0, 0, 0];
}

function gif(frames: number) {
  const header = [...bytes("GIF89a"), 1, 0, 1, 0, 0, 0, 0];
  const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 1, 0, 0];
  return new Uint8Array([...header, ...Array.from({ length: frames }, () => frame).flat(), 0x3b]);
}

describe("isAnimatedImage", () => {
  it("counts the frames of a GIF", () => {
    expect(isAnimatedImage(gif(1), "image/gif")).toBe(false);
    expect(isAnimatedImage(gif(3), "image/gif")).toBe(true);
  });

  it("finds the animation control chunk of an APNG before its image data", () => {
    const still = new Uint8Array([...PNG_SIGNATURE, ...pngChunk("IHDR", 13), ...pngChunk("IDAT", 4), ...pngChunk("IEND")]);
    const animated = new Uint8Array([...PNG_SIGNATURE, ...pngChunk("IHDR", 13), ...pngChunk("acTL", 8), ...pngChunk("IDAT", 4)]);
    expect(isAnimatedImage(still, "image/png")).toBe(false);
    expect(isAnimatedImage(animated, "image/png")).toBe(true);
  });

  it("reads the animation flag and chunks of a WebP", () => {
    const riff = (...chunks: number[][]) => bytes("RIFF", uint32LittleEndian(4 + chunks.flat().length), "WEBP", chunks.flat());
    const vp8x = (flags: number) => [...bytes("VP8X"), ...uint32LittleEndian(10), flags, ...Array<number>(9).fill(0)];
    expect(isAnimatedImage(riff([...bytes("VP8 "), ...uint32LittleEndian(2), 0, 0]), "image/webp")).toBe(false);
    expect(isAnimatedImage(riff(vp8x(0)), "image/webp")).toBe(false);
    expect(isAnimatedImage(riff(vp8x(0x02)), "image/webp")).toBe(true);
    expect(isAnimatedImage(riff([...bytes("ANIM"), ...uint32LittleEndian(0)]), "image/webp")).toBe(true);
  });

  it("recognizes an AVIF image sequence by its brand", () => {
    expect(isAnimatedImage(bytes(uint32(20), "ftyp", "avif", uint32(0), "mif1"), "image/avif")).toBe(false);
    expect(isAnimatedImage(bytes(uint32(20), "ftyp", "avis", uint32(0), "msf1"), "image/avif")).toBe(true);
  });

  it("treats other types as still", () => {
    expect(isAnimatedImage(gif(3), "image/jpeg")).toBe(false);
  });
});
