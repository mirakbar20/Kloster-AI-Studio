import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Layout } from "./components/layout";
import { folderIn, LANGUAGES, localPath } from "./languages";
import { accountPages, accountPagesOf, notFoundPages, pagesOf, type Page } from "./pages";
import { structuredData } from "./structured-data";
import { missingBeforeLaunch, siteConfig, type SiteConfig } from "./site";

export { missingBeforeLaunch } from "./site";

interface Assets {
  script: string;
  styles: string[];
}

interface OutputFile {
  path: string;
  content: string;
}

/** Tells search engines where the same page is in the other languages. */
const alternates = (path: string, origin: string) =>
  [...LANGUAGES.map(({ id }) => ({ language: id, folder: id })), DEFAULT_VERSION].map(
    ({ language, folder }) => ({ language, href: new URL(localPath(folder, path), origin).href }),
  );

const OPEN_GRAPH_LOCALES = {
  en: "en_US",
  ru: "ru_RU",
  uz: "uz_UZ",
  es: "es_ES",
  tr: "tr_TR",
  zh: "zh_CN",
  de: "de_DE",
  fr: "fr_FR",
  pt: "pt_BR",
  ja: "ja_JP",
  ko: "ko_KR",
};
const DEFAULT_VERSION = { language: "x-default", folder: "en" } as const;

function Document({
  site,
  page,
  assets,
  children,
}: {
  site: SiteConfig;
  page: Page;
  assets: Assets;
  children: ReactNode;
}) {
  const isAccount = accountPages.includes(page);
  const indexed =
    !notFoundPages.includes(page) && !isAccount && missingBeforeLaunch(site).length === 0;
  const address = site.url ? new URL(localPath(page.language, page.path), site.url).href : null;
  const about = indexed ? structuredData(page, site) : null;
  const publisher = site.adsensePublisherId ? `ca-${site.adsensePublisherId}` : null;

  return (
    <html lang={page.language}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {isAccount ? (
          <meta
            httpEquiv="Content-Security-Policy"
            content={`default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src ${site.accountServer}`}
          />
        ) : null}
        <title>{page.title}</title>
        <meta name="description" content={page.description} />
        {indexed ? null : <meta name="robots" content="noindex" />}
        {address ? <link rel="canonical" href={address} /> : null}
        {indexed
          ? alternates(page.path, site.url!).map(({ language, href }) => (
              <link key={language} rel="alternate" hrefLang={language} href={href} />
            ))
          : null}
        <link rel="icon" type="image/svg+xml" href="/kloster-mark.svg" />
        <meta name="theme-color" content="#141414" />
        <meta property="og:locale" content={OPEN_GRAPH_LOCALES[page.language]} />
        <meta property="og:type" content={page.article ? "article" : "website"} />
        <meta property="og:site_name" content="Kloster AI Studio" />
        <meta property="og:title" content={page.title} />
        <meta property="og:description" content={page.description} />
        {address ? <meta property="og:url" content={address} /> : null}
        {site.url ? (
          <>
            <meta property="og:image" content={new URL("/images/share.png", site.url).href} />
            <meta name="twitter:card" content="summary_large_image" />
          </>
        ) : null}
        {about ? (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: about }} />
        ) : null}
        {site.googleSiteVerification && page.language === "en" && page.path === "/" ? (
          <meta name="google-site-verification" content={site.googleSiteVerification} />
        ) : null}
        {publisher ? <meta name="google-adsense-account" content={publisher} /> : null}
        {assets.styles.map((href) => (
          <link key={href} rel="stylesheet" href={href} />
        ))}
        <script type="module" src={assets.script} />
        {publisher && page.ads ? (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${publisher}`}
            crossOrigin="anonymous"
          />
        ) : null}
      </head>
      <body>{children}</body>
    </html>
  );
}

function renderPage(page: Page, assets: Assets, site: SiteConfig): string {
  return `<!doctype html>${renderToStaticMarkup(
    <Document site={site} page={page} assets={assets}>
      <Layout site={site} language={page.language} path={page.path}>
        {page.render(site)}
      </Layout>
    </Document>,
  )}`;
}

function sitemap(site: SiteConfig, origin: string): string {
  const urls = pagesOf(site).map(({ language, path, updated }) => {
    const lastModified = updated?.(site);
    return `<url><loc>${new URL(localPath(language, path), origin).href}</loc>${
      lastModified ? `<lastmod>${lastModified}</lastmod>` : ""
    }</url>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>\n`;
}

/** Every file with a function for its content, so that one page can be shown without the others. */
function filesOf(assets: Assets, site: SiteConfig): { path: string; render: () => string }[] {
  const files = [...pagesOf(site), ...accountPagesOf(site)].map((page) => ({
    path: `${localPath(page.language, page.path).slice(1)}index.html`,
    render: () => renderPage(page, assets, site),
  }));

  for (const page of notFoundPages) {
    files.push({
      path: localPath(page.language, page.path).slice(1),
      render: () => renderPage(page, assets, site),
    });
  }

  files.push({
    path: "robots.txt",
    render: () =>
      `User-agent: *\nAllow: /\n${site.url ? `\nSitemap: ${site.url}/sitemap.xml\n` : ""}`,
  });

  const { url } = site;
  if (url) {
    files.push({ path: "sitemap.xml", render: () => sitemap(site, url) });
  }

  if (site.adsensePublisherId) {
    files.push({
      path: "ads.txt",
      render: () => `google.com, ${site.adsensePublisherId}, DIRECT, f08c47fec0942fa0\n`,
    });
  }

  return files;
}

export function renderSite(assets: Assets, site: SiteConfig = siteConfig): OutputFile[] {
  return filesOf(assets, site).map(({ path, render }) => ({ path, content: render() }));
}

const CONTENT_TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  xml: "application/xml; charset=utf-8",
};

/** One file of the site for the development server. */
export function renderPath(pathname: string, assets: Assets) {
  const files = filesOf(assets, siteConfig);
  const path = pathname.slice(1);
  const file =
    files.find(
      (candidate) => candidate.path === (/(^|\/)$/.test(path) ? `${path}index.html` : path),
    ) ?? null;
  const shown = file ?? files.find((candidate) => candidate.path === `${folderIn(path)}404.html`)!;

  return {
    found: file !== null,
    content: shown.render(),
    contentType: CONTENT_TYPES[shown.path.split(".").at(-1) ?? "html"],
  };
}
