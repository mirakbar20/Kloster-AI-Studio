import { Container, pageTitle, textLink } from "../components/layout";
import { Prose } from "../components/prose";
import { formatDate, type Language } from "../languages";
import type { SiteConfig } from "../site";
import { whatsNew } from "../text/whats-new";
import { notesOf, releasedVersions } from "../versions";

export function WhatsNewPage({ site, language }: { site: SiteConfig; language: Language }) {
  const t = whatsNew[language];

  return (
    <Container className="pt-12 sm:pt-20">
      <h1 className={pageTitle}>{t.pageTitle}</h1>
      <p className="mt-5 max-w-[42rem] text-lg leading-8 text-ink-muted">{t.intro}</p>
      <div className="mt-16 divide-y divide-line-strong border-y-2 border-lime">
        {releasedVersions.map(({ version, released }) => (
          <article
            key={version}
            id={`v${version}`}
            aria-labelledby={`title-${version}`}
            className="grid scroll-mt-24 gap-x-12 gap-y-6 py-10 sm:py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]"
          >
            <div className="self-start xl:sticky xl:top-24">
              <p className="font-display text-section text-lime">{version}</p>
              <p className="mt-3 text-ink-muted">
                <time dateTime={released}>{formatDate(released, language)}</time>
              </p>
            </div>
            <div>
              <h2 id={`title-${version}`} className="text-entry font-bold sm:text-[1.5rem]">
                {t.titles[version]}
              </h2>
              <div className="prose mt-5">
                <Prose text={notesOf(version, language)} site={site} language={language} />
              </div>
            </div>
          </article>
        ))}
      </div>
      <p className="mt-8">
        <a className={textLink} href={`${site.repositoryUrl}/releases`}>
          {t.files}
        </a>
      </p>
    </Container>
  );
}
