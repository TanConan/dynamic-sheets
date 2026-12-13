import { i18n } from "@/i18n";
import { joinParts, partsText, stringParts, type StringPart } from "@/script";

export type RichMessage = string | readonly StringPart[];

export type RichParams = Readonly<Record<string, string | number | readonly StringPart[]>>;

const PLACEHOLDER_START = "\uE000";
const PLACEHOLDER_END = "\uE001";
const PLACEHOLDER = new RegExp(`(${PLACEHOLDER_START}\\d+${PLACEHOLDER_END})`);

function placeholder(index: number) {
  return `${PLACEHOLDER_START}${index}${PLACEHOLDER_END}`;
}

function placeholderIndex(piece: string) {
  return piece.startsWith(PLACEHOLDER_START) && piece.endsWith(PLACEHOLDER_END) ? Number(piece.slice(1, -1)) : undefined;
}

export function richMessage(key: string, params: RichParams, plural?: number): RichMessage {
  const richParams: (readonly StringPart[])[] = [];
  const plainParams = Object.fromEntries(
    Object.entries(params).map(([name, value]) => {
      if (typeof value === "string" || typeof value === "number") {
        return [name, value];
      }
      richParams.push(value);
      return [name, placeholder(richParams.length - 1)];
    }),
  );
  const text = plural === undefined ? i18n.global.t(key, plainParams) : i18n.global.t(key, plainParams, plural);
  const parts = text.split(PLACEHOLDER).flatMap((piece): readonly StringPart[] => {
    const index = placeholderIndex(piece);
    return index === undefined ? [piece] : (richParams[index] ?? []);
  });
  const joined = joinParts(parts);
  return typeof joined === "string" ? joined : stringParts(joined);
}

export function richMessageText(message: RichMessage) {
  return typeof message === "string" ? message : partsText(message, (reference) => reference.key);
}

export function isBlankMessage(message: RichMessage) {
  return typeof message === "string" ? message.trim() === "" : message.every((part) => typeof part === "string" && part.trim() === "");
}
