export type Language = "en" | "ru" | "uz";

/** Every language is listed under its own name, so it can be found in a foreign interface. */
export const LANGUAGES: { id: Language; name: string }[] = [
  { id: "uz", name: "Oʻzbekcha" },
  { id: "ru", name: "Русский" },
  { id: "en", name: "English" },
];

export const LOCALES: Record<Language, string> = {
  en: "en-US",
  ru: "ru-RU",
  uz: "uz-Latn-UZ",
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
