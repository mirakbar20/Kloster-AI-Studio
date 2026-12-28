export type Language = "en" | "ru" | "uz" | "de" | "es" | "fr" | "pt" | "tr" | "zh" | "ja" | "ko";

/** Every language is listed under its own name, so it can be found on a foreign page. */
export const LANGUAGES: { id: Language; name: string; locale: string }[] = [
  { id: "uz", name: "Oʻzbekcha", locale: "uz-Latn-UZ" },
  { id: "ru", name: "Русский", locale: "ru-RU" },
  { id: "en", name: "English", locale: "en-GB" },
  { id: "de", name: "Deutsch", locale: "de-DE" },
  { id: "es", name: "Español", locale: "es-ES" },
  { id: "fr", name: "Français", locale: "fr-FR" },
  { id: "pt", name: "Português (Brasil)", locale: "pt-BR" },
  { id: "tr", name: "Türkçe", locale: "tr-TR" },
  { id: "zh", name: "简体中文", locale: "zh-CN" },
  { id: "ja", name: "日本語", locale: "ja-JP" },
  { id: "ko", name: "한국어", locale: "ko-KR" },
];

/** English is at the root, the other languages are in folders of their own. */
export const localPath = (language: Language, path: string) =>
  language === "en" ? path : `/${language}${path}`;

/** The folder of the language in an address without the slash at the start, such as `ru/`. */
export const folderIn = (path: string) => {
  const folder = path.slice(0, path.indexOf("/") + 1);

  return LANGUAGES.some(({ id }) => id !== "en" && folder === `${id}/`) ? folder : "";
};

/** The privacy policy and the page about the site name these languages, so change them together. */
export const hasAds = (language: Language) => language === "en" || language === "ru";

/** A text that is missing in one language is a type error. */
export const translations = <Text>(texts: {
  en: Text;
  ru: NoInfer<Text>;
  uz: NoInfer<Text>;
  es: NoInfer<Text>;
  tr: NoInfer<Text>;
  zh: NoInfer<Text>;
  de: NoInfer<Text>;
  fr: NoInfer<Text>;
  pt: NoInfer<Text>;
  ja: NoInfer<Text>;
  ko: NoInfer<Text>;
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
