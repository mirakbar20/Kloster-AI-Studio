import { MarkFace } from "../../../desktop/src/components/brand/mark-face";
import type { ReactNode } from "react";
import { LANGUAGES, localPath, type Language } from "../languages";
import { hasAccounts, hasPlans, type SiteConfig } from "../site";
import { common } from "../text/common";
import { whatsNew } from "../text/whats-new";
import { NewYearCrew, NewYearLights } from "./new-year";
import { pageTitle } from "./styles";

export { pageTitle, primaryButton, secondaryButton, sectionTitle, textLink } from "./styles";

const headerLink =
  "inline-flex min-h-11 items-center whitespace-nowrap px-3 text-ink-muted transition-colors duration-100 hover:text-lime aria-[current]:text-foreground";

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
      className="-mr-3 text-sm xl:border-l xl:border-line-strong xl:pl-3"
    >
      <details data-languages className="group relative">
        <summary
          className={`${headerLink} cursor-pointer select-none gap-2 text-foreground [&::-webkit-details-marker]:hidden`}
        >
          <span className="sr-only">{common[language].languageMenu}: </span>
          {LANGUAGES.find(({ id }) => id === language)!.name}
          <span
            aria-hidden="true"
            className="size-2 -translate-y-0.5 rotate-45 border-b-2 border-r-2 border-current group-open:translate-y-0.5 group-open:-rotate-[135deg]"
          />
        </summary>
        <ul className="absolute right-3 top-full z-30 grid w-max grid-cols-2 border-2 border-lime bg-background">
          {LANGUAGES.map(({ id, name }) => (
            <li key={id}>
              <a
                href={localPath(id, path === "/404.html" ? "/" : path)}
                hrefLang={id}
                lang={id}
                aria-current={id === language ? "true" : undefined}
                className={`${headerLink} w-full aria-[current]:bg-elevated`}
              >
                {name}
              </a>
            </li>
          ))}
        </ul>
      </details>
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
    ...(hasPlans(site) ? [{ path: "/pricing/", label: t.prices }] : []),
    { path: "/download/", label: t.download },
    { path: "/whats-new/", label: whatsNew[language].pageTitle },
    { path: "/about/", label: t.about },
    ...(hasAccounts(site) ? [{ path: "/account/", label: t.account }] : []),
  ];
  const more = [
    { path: "/contact/", label: t.contact },
    { path: "/privacy/", label: t.privacy },
    { path: "/terms/", label: t.terms },
    ...(hasPlans(site) ? [{ path: "/refunds/", label: t.refunds }] : []),
  ];

  // Three links fit on a phone. The others are in the footer, and the account shows the prices too.
  const wide = [
    "/whats-new/",
    ...(hasPlans(site) ? ["/about/"] : []),
    ...(hasAccounts(site) ? ["/pricing/"] : []),
  ];

  return (
    <>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-30 focus:bg-elevated focus:px-4 focus:py-3"
      >
        {t.skip}
      </a>
      <header className="relative z-20 border-b-2 border-lime bg-background xl:sticky xl:top-0">
        <Container className="flex min-h-14 flex-wrap items-center gap-x-6 py-1.5">
          <a
            href={localPath(language, "/")}
            className="mr-auto flex min-h-11 items-center gap-2.5 font-display text-[0.8125rem] uppercase"
            lang="en"
          >
            <span className="mark size-7">
              <img src="/brand/mark-base.svg" data-winter="/brand/winter/mark-base.svg" alt="" />
              <MarkFace />
            </span>
            <span>
              Kloster<span className="max-sm:sr-only"> AI Studio</span>
            </span>
          </a>
          <div className="order-last -mx-3 w-[calc(100%+1.5rem)] xl:order-none xl:w-auto">
            <nav aria-label={t.mainMenu} className="flex text-[0.8125rem] sm:text-[0.9375rem]">
              {main.map((link) => (
                <a
                  key={link.path}
                  href={localPath(language, link.path)}
                  aria-current={path === link.path ? "page" : undefined}
                  className={`${headerLink} ${wide.includes(link.path) ? "max-sm:hidden" : ""}`}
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
      <footer
        className={`relative border-t-2 border-lime bg-background ${path === "/" ? "" : "mt-28"}`}
      >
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
                    className="inline-flex min-h-11 items-center px-3 transition-colors duration-100 hover:text-lime"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={site.repositoryUrl}
                  className="inline-flex min-h-11 items-center px-3 transition-colors duration-100 hover:text-lime"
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
  title: ReactNode;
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
