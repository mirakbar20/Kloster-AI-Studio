import { chat } from "@/i18n/areas/chat";
import { commands } from "@/i18n/areas/commands";
import { common } from "@/i18n/areas/common";
import { composer } from "@/i18n/areas/composer";
import { errors } from "@/i18n/areas/errors";
import { extensions } from "@/i18n/areas/extensions";
import { git } from "@/i18n/areas/git";
import { history } from "@/i18n/areas/history";
import { home } from "@/i18n/areas/home";
import { kloster } from "@/i18n/areas/kloster";
import { models } from "@/i18n/areas/models";
import { panel } from "@/i18n/areas/panel";
import { projects } from "@/i18n/areas/projects";
import { report } from "@/i18n/areas/report";
import { run } from "@/i18n/areas/run";
import { settings } from "@/i18n/areas/settings";
import { shell } from "@/i18n/areas/shell";
import { updates } from "@/i18n/areas/updates";
import { workflow } from "@/i18n/areas/workflow";
import { type BaseLanguage, type Language } from "@/i18n/language";
import { de } from "@/i18n/locales/de";
import { es } from "@/i18n/locales/es";
import { fr } from "@/i18n/locales/fr";
import { ja } from "@/i18n/locales/ja";
import { ko } from "@/i18n/locales/ko";
import { pt } from "@/i18n/locales/pt";
import { tr } from "@/i18n/locales/tr";
import { zh } from "@/i18n/locales/zh";
import { useUIStore } from "@/stores/ui-store";

const AREAS = {
  chat,
  commands,
  common,
  composer,
  errors,
  extensions,
  git,
  history,
  home,
  kloster,
  models,
  panel,
  projects,
  report,
  run,
  settings,
  shell,
  updates,
  workflow,
};

export type Messages = { [Area in keyof typeof AREAS]: (typeof AREAS)[Area]["en"] };

const BASE_LANGUAGES: BaseLanguage[] = ["en", "ru", "uz"];
const BASE_MESSAGES = Object.fromEntries(
  BASE_LANGUAGES.map((id) => [
    id,
    Object.fromEntries(Object.entries(AREAS).map(([area, texts]) => [area, texts[id]])),
  ]),
) as unknown as Record<BaseLanguage, Messages>;
const MESSAGES: Record<Language, Messages> = {
  ...BASE_MESSAGES,
  de,
  es,
  fr,
  ja,
  ko,
  pt,
  tr,
  zh,
};

export function messagesIn(language: Language): Messages {
  return MESSAGES[language] ?? MESSAGES.en;
}

/** Interface texts in the chosen language. The component re-renders when the language changes. */
export function useT(): Messages {
  return messagesIn(useUIStore((state) => state.language));
}

/** The same texts for code outside React. */
export function getMessages(): Messages {
  return messagesIn(useUIStore.getState().language);
}
