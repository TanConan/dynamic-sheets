import { createI18n } from "vue-i18n";

import en from "@/i18n/locales/en.json";
import { setNumberLocale } from "@/script/number-format";

export type MessageSchema = typeof en;

export const fallbackLocale = "en";

const localeModules = import.meta.glob<MessageSchema>("./locales/*.json", { eager: true, import: "default" });

const messages = Object.fromEntries(Object.entries(localeModules).map(([path, localeMessages]) => [localeFromPath(path), localeMessages]));

export const availableLocales = Object.keys(messages);

function localeFromPath(path: string) {
  return path.slice(path.lastIndexOf("/") + 1, -".json".length);
}

function detectLocale() {
  const preferred = navigator.languages.map((language) => language.split("-")[0]);
  return preferred.find((language) => language !== undefined && availableLocales.includes(language)) ?? fallbackLocale;
}

export const i18n = createI18n({
  legacy: false,
  locale: detectLocale(),
  fallbackLocale,
  messages,
});

setNumberLocale(i18n.global.locale.value);

declare module "vue-i18n" {
  export interface DefineLocaleMessage extends MessageSchema {}
}
