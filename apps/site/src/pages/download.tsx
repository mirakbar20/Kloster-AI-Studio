import { DownloadChoice } from "../components/download-choice";
import { Container, secondaryButton } from "../components/layout";
import { Prose } from "../components/prose";
import { readDocument } from "../content";
import { downloadAddress, downloadsOf, SYSTEMS } from "../downloads";
import type { Language } from "../languages";
import type { SiteConfig } from "../site";
import { download } from "../text/download";

export function DownloadPage({ site, language }: { site: SiteConfig; language: Language }) {
  const t = download[language];

  return (
    <Container className="pt-14 sm:pt-20">
      <h1 className="max-w-3xl text-balance text-3xl font-semibold tracking-tight sm:text-[2.75rem] sm:leading-[1.15]">
        {t.title}
      </h1>
      <div className="mt-8">
        <DownloadChoice site={site} language={language} />
      </div>

      <h2 className="mt-16 text-2xl font-semibold tracking-tight">{t.allVersions}</h2>
      <ul className="mt-6 max-w-4xl divide-y divide-line-strong border-y border-line-strong">
        {SYSTEMS.map((system) => (
          <li
            key={system}
            className="grid gap-x-8 gap-y-4 py-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
          >
            <div>
              <h3 className="text-lg font-semibold">{t.systems[system].name}</h3>
              <p className="mt-1 max-w-xs text-[0.9375rem] leading-6 text-ink-muted">
                {t.systems[system].needs}
              </p>
            </div>
            {site.installers.includes(system) ? (
              <ul className="flex flex-wrap content-center gap-3">
                {downloadsOf(system).map((id) => (
                  <li key={id}>
                    <a className={secondaryButton} href={downloadAddress(site, id)}>
                      {t.files[id]}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="self-center text-ink-muted">{t.noFile}</p>
            )}
          </li>
        ))}
      </ul>

      <div className="prose mt-16">
        <Prose text={readDocument(language, "download").body} site={site} language={language} />
      </div>
    </Container>
  );
}
