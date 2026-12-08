const PNG_SIGNATURE_LENGTH = 8;
const GIF_HEADER_LENGTH = 13;
const GIF_IMAGE = 0x2c;
const GIF_EXTENSION = 0x21;
const WEBP_ANIMATION_FLAG = 0x02;

export function isAnimatedImage(bytes: Uint8Array, type: string) {
  switch (type) {
    case "image/gif":
      return gifFrameCount(bytes) > 1;
    case "image/png":
      return pngHasAnimation(bytes);
    case "image/webp":
      return webpHasAnimation(bytes);
    case "image/avif":
      return avifHasSequence(bytes);
    default:
      return false;
  }
}

function text(bytes: Uint8Array, start: number, length: number) {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

function uint32(bytes: Uint8Array, start: number) {
  return (((bytes[start] ?? 0) << 24) | ((bytes[start + 1] ?? 0) << 16) | ((bytes[start + 2] ?? 0) << 8) | (bytes[start + 3] ?? 0)) >>> 0;
}

function uint32LittleEndian(bytes: Uint8Array, start: number) {
  return ((bytes[start] ?? 0) | ((bytes[start + 1] ?? 0) << 8) | ((bytes[start + 2] ?? 0) << 16) | ((bytes[start + 3] ?? 0) << 24)) >>> 0;
}

function colorTableLength(flags: number) {
  return flags & 0x80 ? 3 * 2 ** ((flags & 0x07) + 1) : 0;
}

function skipSubBlocks(bytes: Uint8Array, start: number) {
  let position = start;
  while (position < bytes.length) {
    const length = bytes[position] ?? 0;
    position += 1 + length;
    if (length === 0) {
      break;
    }
  }
  return position;
}

function gifFrameCount(bytes: Uint8Array) {
  let position = GIF_HEADER_LENGTH + colorTableLength(bytes[10] ?? 0);
  let frames = 0;
  while (position < bytes.length && frames < 2) {
    const block = bytes[position];
    if (block === GIF_IMAGE) {
      frames++;
      position = skipSubBlocks(bytes, position + 10 + colorTableLength(bytes[position + 9] ?? 0) + 1);
    } else if (block === GIF_EXTENSION) {
      position = skipSubBlocks(bytes, position + 2);
    } else {
      break;
    }
  }
  return frames;
}

function pngHasAnimation(bytes: Uint8Array) {
  let position = PNG_SIGNATURE_LENGTH;
  while (position + 8 <= bytes.length) {
    const type = text(bytes, position + 4, 4);
    if (type === "acTL") {
      return true;
    }
    if (type === "IDAT") {
      return false;
    }
    position += 12 + uint32(bytes, position);
  }
  return false;
}

function webpHasAnimation(bytes: Uint8Array) {
  if (text(bytes, 0, 4) !== "RIFF" || text(bytes, 8, 4) !== "WEBP") {
    return false;
  }
  let position = 12;
  while (position + 8 <= bytes.length) {
    const type = text(bytes, position, 4);
    if (type === "ANIM" || type === "ANMF") {
      return true;
    }
    if (type === "VP8X") {
      return ((bytes[position + 8] ?? 0) & WEBP_ANIMATION_FLAG) !== 0;
    }
    const length = uint32LittleEndian(bytes, position + 4);
    position += 8 + length + (length % 2);
  }
  return false;
}

function avifHasSequence(bytes: Uint8Array) {
  if (text(bytes, 4, 4) !== "ftyp") {
    return false;
  }
  const end = Math.min(bytes.length, uint32(bytes, 0));
  for (let position = 8; position + 4 <= end; position += 4) {
    if (text(bytes, position, 4) === "avis") {
      return true;
    }
  }
  return false;
}
