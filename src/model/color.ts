import { clamp } from "@/model/clamp";

const HEX_COLOR = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const CSS_WIDE_KEYWORDS = /^(inherit|initial|unset|revert|revert-layer|currentcolor)$/i;
const CHANNELS = /^(?:color\(srgb|rgba?\()\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/;

export function parseHexColor(text: string): string | undefined {
  const digits = HEX_COLOR.exec(text.trim())?.[1];
  if (digits === undefined) {
    return undefined;
  }
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join("") : digits;
  return `#${full.toLowerCase()}`;
}

export function cssColorToHex(text: string): string | undefined {
  const hex = parseHexColor(text);
  if (hex !== undefined) {
    return hex;
  }

  const value = text.trim();
  if (CSS_WIDE_KEYWORDS.test(value) || !CSS.supports("color", value)) {
    return undefined;
  }

  const probe = document.createElement("span");
  probe.style.color = `color-mix(in srgb, ${value} 100%, transparent)`;
  document.body.append(probe);
  const computed = getComputedStyle(probe).color;
  probe.remove();

  return channelsToHex(computed);
}

function channelsToHex(computed: string): string | undefined {
  const match = CHANNELS.exec(computed);
  if (match === null) {
    return undefined;
  }
  const scale = computed.startsWith("color(") ? 255 : 1;
  const channels = match.slice(1, 4).map((channel) => Math.round(clamp(Number(channel) * scale, 0, 255)));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

type Triple = readonly [number, number, number];

function mapTriple([first, second, third]: Triple, transform: (value: number) => number): Triple {
  return [transform(first), transform(second), transform(third)];
}

function hexToRgb(hex: string): Triple {
  const value = Number.parseInt(hex.slice(1), 16);
  return mapTriple([value >> 16, value >> 8, value], (channel) => (channel & 255) / 255);
}

function rgbToHex(rgb: Triple) {
  const channels = mapTriple(rgb, (channel) => Math.round(clamp(channel, 0, 1) * 255));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function toLinear(channel: number) {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function fromLinear(channel: number) {
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
}

function rgbToOklab(rgb: Triple): Triple {
  const [r, g, b] = mapTriple(rgb, toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToRgb([lightness, a, b]: Triple): Triple {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear: Triple = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return mapTriple(linear, (channel) => fromLinear(clamp(channel, 0, 1)));
}

export function invertLightness(hex: string) {
  const [lightness, a, b] = rgbToOklab(hexToRgb(hex));
  return rgbToHex(oklabToRgb([1 - lightness, a, b]));
}

function relativeLuminance(hex: string) {
  const [r, g, b] = mapTriple(hexToRgb(hex), toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(first: string, second: string) {
  const [a, b] = [relativeLuminance(first), relativeLuminance(second)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
