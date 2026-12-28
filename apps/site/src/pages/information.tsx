import { TextPage } from "../components/layout";
import { Prose } from "../components/prose";
import { titleText } from "../components/title";
import { readDocument } from "../content";
import { formatDate, localPath, type Language } from "../languages";
import type { SiteConfig } from "../site";
import { common } from "../text/common";

/** About, contact, privacy, and terms: a text from `src/content` with a title. */
export function DocumentPage({
  name,
  site,
  language,
  updated,
}: {
  name: string;
  site: SiteConfig;
  language: Language;
  updated?: string;
}) {
  const { title, body } = readDocument(language, name);

  return (
    <TextPage
      title={titleText(title, language)}
      intro={updated ? common[language].lastUpdated(formatDate(updated, language)) : undefined}
    >
      <Prose text={body} site={site} language={language} />
    </TextPage>
  );
}

export function NotFoundPage({ language }: { language: Language }) {
  const t = common[language];

  return (
    <TextPage title={t.notFound} intro={t.notFoundDetail}>
      <p>
        <a href={localPath(language, "/")}>{t.toStart}</a>
      </p>
      <p>
        <a href={localPath(language, "/guides/")}>{t.toGuides}</a>
      </p>
    </TextPage>
  );
}
