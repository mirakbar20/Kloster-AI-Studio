import { MarkFace } from "../../../desktop/src/components/brand/mark-face";
import type { ReactNode } from "react";
import { LANGUAGES, localPath, type Language } from "../languages";
import type { SiteConfig } from "../site";
import { common } from "../text/common";
import { NewYearCrew, NewYearLights } from "./new-year";

export const primaryButton =
  "inline-flex min-h-11 items-center rounded-lg bg-foreground px-6 py-3 font-semibold text-background transition duration-150 hover:bg-foreground/85 active:scale-[0.97]";
export const secondaryButton =
  "inline-flex min-h-11 items-center rounded-lg border border-foreground px-6 py-3 font-semibold text-foreground transition duration-150 hover:bg-foreground hover:text-background active:scale-[0.97]";
export const pageTitle =
  "max-w-[20ch] text-balance font-display text-section font-bold sm:text-[4.5rem]";
export const sectionTitle = "text-balance font-display text-section font-bold";
export const textLink =
  "text-foreground underline decoration-ink-subtle underline-offset-4 transition-colors hover:decoration-foreground";

const headerLink =
  "inline-flex min-h-11 items-center rounded-lg px-3 text-ink-muted transition-colors hover:text-foreground aria-[current]:text-foreground";

export function Container({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`mx-auto w-full max-w-[82rem] px-5 sm:px-10 ${className}`}>{children}</div>
  );
}

/** The same page in the other languages. A missing page leads to the start page. */
function LanguageLinks({ language, path }: { language: Language; path: string }) {
  return (
    <nav
      aria-label={common[language].languageMenu}
      className="-mr-2 flex text-sm sm:-mr-3 lg:border-l lg:border-line lg:pl-3"
    >
      {LANGUAGES.map(({ id, name }) => (
        <a
          key={id}
          href={localPath(id, path === "/404.html" ? "/" : path)}
          hrefLang={id}
          lang={id}
          aria-current={id === language ? "true" : undefined}
          className={`${headerLink} px-2 sm:px-3`}
        >
          <span aria-hidden="true" className="uppercase sm:hidden">
            {id}
          </span>
          <span className="sr-only sm:not-sr-only">{name}</span>
        </a>
      ))}
    </nav>
  );
}

export function Layout({
  site,
  language,
  path,
  children,
}: {
  site: SiteConfig;
  language: Language;
  path: string;
  children: ReactNode;
}) {
  const t = common[language];
  const main = [
    { path: "/guides/", label: t.guides },
    { path: "/download/", label: t.download },
    { path: "/about/", label: t.about },
  ];
  const more = [
    { path: "/contact/", label: t.contact },
    { path: "/privacy/", label: t.privacy },
    { path: "/terms/", label: t.terms },
  ];

  return (
    <>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-10 focus:rounded-lg focus:bg-elevated focus:px-4 focus:py-3"
      >
        {t.skip}
      </a>
      <header>
        <Container className="flex min-h-16 flex-wrap items-center gap-x-6 py-3">
          <a
            href={localPath(language, "/")}
            className="mr-auto flex min-h-11 items-center gap-2.5 font-display text-[1.375rem] font-bold"
          >
            <span className="mark size-7">
              <img src="/brand/mark-base.svg" data-winter="/brand/winter/mark-base.svg" alt="" />
              <MarkFace />
            </span>
            Kloster AI Studio
          </a>
          <div className="order-last -mx-3 w-[calc(100%+1.5rem)] lg:order-none lg:w-auto">
            <nav aria-label={t.mainMenu} className="flex text-[0.9375rem]">
              {main.map((link) => (
                <a
                  key={link.path}
                  href={localPath(language, link.path)}
                  aria-current={path === link.path ? "page" : undefined}
                  className={headerLink}
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </div>
          <LanguageLinks language={language} path={path} />
        </Container>
      </header>
      <NewYearLights />
      <main id="content">{children}</main>
      <footer className="mt-28 border-t border-foreground">
        <Container className="relative flex flex-col gap-6 py-10 text-sm text-ink-muted md:flex-row md:items-center md:justify-between">
          <NewYearCrew language={language} />
          <p className="max-w-sm leading-6">
            {t.summary}
            {site.operatorName ? ` ${t.runBy(site.operatorName)}` : null}
          </p>
          <nav aria-label={t.footerMenu}>
            <ul className="-mx-3 flex flex-wrap md:justify-end">
              {[...main, ...more].map((link) => (
                <li key={link.path}>
                  <a
                    href={localPath(language, link.path)}
                    className="inline-flex min-h-11 items-center px-3 transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={site.repositoryUrl}
                  className="inline-flex min-h-11 items-center px-3 transition-colors hover:text-foreground"
                >
                  GitHub
                </a>
              </li>
            </ul>
          </nav>
        </Container>
      </footer>
    </>
  );
}

/** A page that is mostly text. */
export function TextPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Container className="pt-12 sm:pt-20">
      <h1 className={pageTitle}>{title}</h1>
      {intro ? (
        <div className="mt-6 max-w-[42rem] text-lg leading-8 text-ink-muted">{intro}</div>
      ) : null}
      <div className="prose mt-10">{children}</div>
    </Container>
  );
}
