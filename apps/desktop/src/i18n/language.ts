export type Language = "en" | "ru" | "uz" | "es" | "tr" | "zh";
export type BaseLanguage = "en" | "ru" | "uz";

/** Every language is listed under its own name, so it can be found in a foreign interface. */
export const LANGUAGES: { id: Language; name: string }[] = [
  { id: "uz", name: "Oʻzbekcha" },
  { id: "ru", name: "Русский" },
  { id: "en", name: "English" },
  { id: "es", name: "Español" },
  { id: "tr", name: "Türkçe" },
  { id: "zh", name: "简体中文" },
];

export const LOCALES: Record<Language, string> = {
  en: "en-US",
  ru: "ru-RU",
  uz: "uz-Latn-UZ",
  es: "es-ES",
  tr: "tr-TR",
  zh: "zh-CN",
};

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language.id === value);
}

/** The first system language Kloster speaks, or English. */
export function detectLanguage(
  preferred: readonly string[] = typeof navigator === "undefined" ? [] : navigator.languages,
): Language {
  for (const tag of preferred) {
    const language = tag.toLowerCase().split("-")[0];

    if (isLanguage(language)) {
      return language;
    }
  }

  return "en";
}
