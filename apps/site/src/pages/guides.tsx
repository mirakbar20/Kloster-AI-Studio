import { AdPlace } from "../components/ad-place";
import { Container, pageTitle, sectionTitle, TextPage, textLink } from "../components/layout";
import { Prose } from "../components/prose";
import { titleText } from "../components/title";
import { guidePath, guidesIn, type Guide } from "../guides";
import { formatDate, localPath, type Language } from "../languages";
import type { SiteConfig } from "../site";
import { guideTexts } from "../text/guides";

/** Splits a guide before its middle section, so that an ad never cuts through a section. */
export function splitGuide(body: string): [string, string] {
  let inCode = false;
  let position = 0;
  const sections: number[] = [];

  for (const line of body.split("\n")) {
    if (line.trimStart().startsWith("```")) {
      inCode = !inCode;
    } else if (!inCode && line.startsWith("## ")) {
      sections.push(position);
    }
    position += line.length + 1;
  }

  const middle = sections[Math.floor(sections.length / 2)] ?? body.length;
  return [body.slice(0, middle), body.slice(middle)];
}

/** Counting words would make Russian and Uzbek look faster to read than they are. */
const slower: Partial<Record<Language, number>> = { zh: 400, ja: 500, ko: 600 };
const charactersPerMinute = (language: Language) => slower[language] ?? 1300;

export function GuidesPage({ language }: { language: Language }) {
  const t = guideTexts[language];

  return (
    <Container className="pt-12 sm:pt-20">
      <h1 className={pageTitle}>{t.title}</h1>
      <p className="mt-5 max-w-[42rem] text-lg leading-8 text-ink-muted">{t.intro}</p>
      {(["kloster", "code"] as const).map((topic) => (
        <section
          key={topic}
          className="mt-20 grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]"
        >
          <div>
            <h2 className={sectionTitle}>{t.topics[topic].name}</h2>
            <p className="mt-4 max-w-sm leading-7 text-ink-muted">{t.topics[topic].text}</p>
          </div>
          <ul className="divide-y divide-line-strong border-y-2 border-lime">
            {guidesIn(language)
              .filter((guide) => guide.topic === topic)
              .map((guide) => (
                <li key={guide.slug} className="py-5">
                  <a
                    className={`text-lg font-medium ${textLink}`}
                    href={localPath(language, guidePath(guide))}
                  >
                    {guide.title}
                  </a>
                  <p className="mt-2 max-w-xl leading-7 text-ink-muted">{guide.description}</p>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </Container>
  );
}

export function GuidePage({
  guide,
  site,
  language,
}: {
  guide: Guide;
  site: SiteConfig;
  language: Language;
}) {
  const t = guideTexts[language];
  const related = guidesIn(language)
    .filter((other) => other.topic === guide.topic && other.slug !== guide.slug)
    .slice(0, 3);
  const [start, rest] = splitGuide(guide.body);
  const minutes = Math.max(1, Math.round(guide.body.length / charactersPerMinute(language)));

  return (
    <article>
      <TextPage
        title={titleText(guide.title, language)}
        intro={
          <>
            <p>{guide.description}</p>
            <p className="mt-3 text-sm">{t.facts(formatDate(guide.updated, language), minutes)}</p>
          </>
        }
      >
        <Prose text={start} site={site} language={language} />
        <AdPlace place="middle" site={site} language={language} />
        <Prose text={rest} site={site} language={language} />
        <AdPlace place="end" site={site} language={language} />
      </TextPage>
      <Container className="mt-20">
        <nav aria-labelledby="related" className="max-w-[42rem] border-t border-line-strong pt-8">
          <h2 id="related" className="font-semibold">
            {t.next}
          </h2>
          <ul className="mt-4 space-y-3">
            {related.map((other) => (
              <li key={other.slug}>
                <a className={textLink} href={localPath(language, guidePath(other))}>
                  {other.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </Container>
    </article>
  );
}
