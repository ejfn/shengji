import { gameLogger } from "../utils/gameLogger";

import commonEn from "./en/common.json";
import gameEn from "./en/game.json";
import modalsEn from "./en/modals.json";
import trumpDeclarationEn from "./en/trumpDeclaration.json";

import commonZh from "./zh/common.json";
import gameZh from "./zh/game.json";
import modalsZh from "./zh/modals.json";
import trumpDeclarationZh from "./zh/trumpDeclaration.json";

export type Language = "en" | "zh";
export type Namespace = "common" | "game" | "trumpDeclaration" | "modals";

type TranslationTree = Record<string, unknown>;

const resources: Record<Language, Record<Namespace, TranslationTree>> = {
  en: {
    common: commonEn,
    game: gameEn,
    trumpDeclaration: trumpDeclarationEn,
    modals: modalsEn,
  },
  zh: {
    common: commonZh,
    game: gameZh,
    trumpDeclaration: trumpDeclarationZh,
    modals: modalsZh,
  },
};

const LANGUAGE_STORAGE_KEY = "user_language_preference";

let currentLanguage: Language = "en";
const listeners = new Set<() => void>();

function lookup(tree: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, part) => {
    if (acc && typeof acc === "object" && part in (acc as TranslationTree)) {
      return (acc as TranslationTree)[part];
    }
    return undefined;
  }, tree);
}

function interpolate(
  template: string,
  options?: Record<string, unknown>,
): string {
  if (!options) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = options[key];
    return value === undefined || value === null ? "" : String(value);
  });
}

const SIMPLIFIED_CHINESE_TAGS = new Set([
  "zh",
  "zh-cn",
  "zh-sg",
  "zh-hans",
  "zh-hans-cn",
  "zh-hans-sg",
]);

function isSimplifiedChineseTag(tag: string): boolean {
  const normalized = tag.trim().toLowerCase().replaceAll("_", "-");
  if (SIMPLIFIED_CHINESE_TAGS.has(normalized)) return true;
  return normalized.startsWith("zh-hans");
}

export const getSystemLanguage = (): Language => {
  if (typeof navigator !== "undefined") {
    const candidates = [
      navigator.language,
      ...(navigator.languages ?? []),
    ].filter(Boolean);
    if (candidates.some((lang) => isSimplifiedChineseTag(lang))) {
      return "zh";
    }
  }
  return "en";
};

export const getCurrentLanguage = (): Language => currentLanguage;

export function t(
  key: string,
  options?: Record<string, unknown>,
): string {
  const ns = (options?.ns as Namespace | undefined) ?? "common";
  const count = options?.count;
  const pluralKey =
    typeof count === "number" && count !== 1 ? `${key}_plural` : key;
  const tree = resources[currentLanguage][ns] ?? resources.en[ns];
  let value = lookup(tree, pluralKey);
  if (value === undefined) value = lookup(tree, key);
  if (value === undefined) {
    value = lookup(resources.en[ns], pluralKey) ?? lookup(resources.en[ns], key);
  }
  if (options?.returnObjects) {
    return value as unknown as string;
  }
  if (typeof value !== "string") {
    return key;
  }
  return interpolate(value, options);
}

export function tNs(ns: Namespace) {
  return (key: string, options?: Record<string, unknown>) =>
    t(key, { ...options, ns });
}

export async function initI18n(): Promise<void> {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (stored === "en" || stored === "zh") {
      currentLanguage = stored;
    } else {
      currentLanguage = getSystemLanguage();
    }
  } catch (error) {
    gameLogger.warn("locale_load_preference_failed", { error });
    currentLanguage = getSystemLanguage();
  }
  document.documentElement.lang = currentLanguage === "zh" ? "zh-Hans" : "en";
}

export async function changeLanguageCustom(language: Language): Promise<void> {
  currentLanguage = language;
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch (error) {
    gameLogger.error("locale_change_language_failed", { error });
  }
  document.documentElement.lang = language === "zh" ? "zh-Hans" : "en";
  listeners.forEach((listener) => listener());
}

export function onLanguageChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
