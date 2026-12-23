export type Language = "en" | "ru" | "uz";

/** Every language is listed under its own name, so it can be found on a foreign page. */
export const LANGUAGES: { id: Language; name: string; locale: string }[] = [
  { id: "uz", name: "Oʻzbekcha", locale: "uz-Latn-UZ" },
  { id: "ru", name: "Русский", locale: "ru-RU" },
  { id: "en", name: "English", locale: "en-GB" },
];

/** English is at the root, the other languages are in folders of their own. */
export const localPath = (language: Language, path: string) =>
  language === "en" ? path : `/${language}${path}`;

/** A text that is missing in one language is a type error. */
export const translations = <Text>(texts: {
  en: Text;
  ru: NoInfer<Text>;
  uz: NoInfer<Text>;
}): Record<Language, Text> => texts;

export function formatDate(isoDate: string, language: Language): string {
  const { locale } = LANGUAGES.find(({ id }) => id === language)!;

  return new Date(`${isoDate}T00:00:00Z`)
    .toLocaleDateString(locale, {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    })
    .replace(/\sг\.$/, "");
}
