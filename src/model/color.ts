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
