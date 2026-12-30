import type { ReactNode } from "react";
import { readDocument } from "./content";
import { guidePath, guidesIn } from "./guides";
import { hasAds, LANGUAGES, type Language } from "./languages";
import { AccountPage } from "./pages/account";
import { DownloadPage } from "./pages/download";
import { GuidePage, GuidesPage } from "./pages/guides";
import { HomePage } from "./pages/home";
import { DocumentPage, NotFoundPage } from "./pages/information";
import { PricingPage } from "./pages/pricing";
import { WhatsNewPage } from "./pages/whats-new";
import { hasAccounts, hasPlans, type SiteConfig } from "./site";
import { account } from "./text/account";
import { common } from "./text/common";
import { download } from "./text/download";
import { guideTexts } from "./text/guides";
import { home } from "./text/home";
import { pricing } from "./text/pricing";
import { whatsNew } from "./text/whats-new";
import { releasedVersions } from "./versions";

export interface Page {
  language: Language;
  /** The address without the folder of the language. It is the same in every language. */
  path: string;
  title: string;
  description: string;
  render: (site: SiteConfig) => ReactNode;
  updated?: (site: SiteConfig) => string;
  article?: boolean;
  /**
   * Google allows ads only next to real content and only in the languages that the privacy policy
   * names. Contact, legal, error, and download pages stay without ads: near a
   * download button, an ad can be mistaken for the button.
   */
  ads?: boolean;
}

const named = (title: string) => `${title} | Kloster AI Studio`;

function documentPage(
  language: Language,
  name: string,
  updated?: (site: SiteConfig) => string,
): Page {
  const { title, description } = readDocument(language, name);

  return {
    language,
    path: `/${name}/`,
    title: named(title),
    description,
    updated,
    render: (site) => (
      <DocumentPage name={name} site={site} language={language} updated={updated?.(site)} />
    ),
  };
}

function pagesIn(language: Language): Page[] {
  return [
    {
      language,
      path: "/",
      title: home[language].pageTitle,
      description: home[language].description,
      render: (site) => <HomePage site={site} language={language} />,
      updated: () => releasedVersions[0].released,
    },
    {
      language,
      path: "/guides/",
      title: named(guideTexts[language].pageTitle),
      description: guideTexts[language].description,
      render: () => <GuidesPage language={language} />,
    },
    ...guidesIn(language).map((guide) => ({
      language,
      path: guidePath(guide),
      title: named(guide.title),
      description: guide.description,
      render: (site: SiteConfig) => <GuidePage guide={guide} site={site} language={language} />,
      updated: () => guide.updated,
      article: true,
      ads: hasAds(language),
    })),
    {
      language,
      path: "/download/",
      title: download[language].pageTitle,
      description: download[language].description,
      render: (site) => <DownloadPage site={site} language={language} />,
      updated: () => releasedVersions[0].released,
    },
    {
      language,
      path: "/whats-new/",
      title: named(whatsNew[language].pageTitle),
      description: whatsNew[language].description,
      render: (site) => <WhatsNewPage site={site} language={language} />,
      updated: () => releasedVersions[0].released,
    },
    documentPage(language, "about"),
    documentPage(language, "contact"),
    documentPage(language, "privacy", (site) => site.privacyUpdated),
    documentPage(language, "terms", (site) => site.termsUpdated),
  ];
}

export const pages: Page[] = LANGUAGES.flatMap(({ id }) => pagesIn(id));

/** Only for a site that shows the plans. */
const planPages: Page[] = LANGUAGES.flatMap(({ id: language }) => [
  {
    language,
    path: "/pricing/",
    title: named(pricing[language].pageTitle),
    description: pricing[language].description,
    render: (site) => <PricingPage site={site} language={language} />,
  },
  documentPage(language, "refunds", (site) => site.termsUpdated),
]);

/** Every page that search engines may find. */
export const pagesOf = (site: SiteConfig) => (hasPlans(site) ? [...pages, ...planPages] : pages);

export const ACCOUNT_PATH = "/account/";

/** Only for a site whose server is online. They belong to one person, so search engines skip them. */
const accountPages = ({ managedModels }: SiteConfig): Page[] =>
  LANGUAGES.map(({ id: language }) => ({
    language,
    path: ACCOUNT_PATH,
    title: named(account[language].pageTitle),
    description: managedModels
      ? account[language].description
      : account[language].accountsOnly.description,
    render: (site) => <AccountPage site={site} language={language} />,
  }));

export const accountPagesOf = (site: SiteConfig) => (hasAccounts(site) ? accountPages(site) : []);

/** A host shows the nearest one: /ru/404.html for an unknown address below /ru/. */
export const notFoundPages: Page[] = LANGUAGES.map(({ id: language }) => ({
  language,
  path: "/404.html",
  title: named(common[language].notFound),
  description: common[language].notFoundDetail,
  render: () => <NotFoundPage language={language} />,
}));
