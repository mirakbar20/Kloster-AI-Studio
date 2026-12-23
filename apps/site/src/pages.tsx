import type { ReactNode } from "react";
import { guidePath, guides } from "./guides";
import { GuidePage, GuidesPage } from "./pages/guides";
import { HomePage } from "./pages/home";
import { AboutPage, ContactPage, DownloadPage, NotFoundPage, TermsPage } from "./pages/information";
import { PrivacyPage } from "./pages/privacy";
import type { SiteConfig } from "./site";

export interface Page {
  path: string;
  title: string;
  description: string;
  render: (site: SiteConfig) => ReactNode;
  updated?: (site: SiteConfig) => string;
  article?: boolean;
  /**
   * Google allows ads only next to real content. Contact, legal, error, and download pages stay
   * without them. Ads near a download button can be mistaken for the button.
   */
  ads?: boolean;
}

export const pages: Page[] = [
  {
    path: "/",
    title: "Kloster AI Studio: an AI coding app that asks first",
    description:
      "A desktop app for coding with AI. It works in the folder you choose, with your own key, and shows every file change and command before anything happens.",
    render: () => <HomePage />,
  },
  {
    path: "/guides/",
    title: "Guides | Kloster AI Studio",
    description:
      "Practical guides for working with AI on code: review changes, check commands, keep secrets out of prompts, and set up Kloster AI Studio.",
    render: () => <GuidesPage />,
  },
  ...guides.map((guide) => ({
    path: guidePath(guide),
    title: `${guide.title} | Kloster AI Studio`,
    description: guide.description,
    render: () => <GuidePage guide={guide} />,
    updated: () => guide.updated,
    article: true,
    ads: true,
  })),
  {
    path: "/download/",
    title: "Get the app | Kloster AI Studio",
    description:
      "Which systems Kloster AI Studio runs on, how to get it today, what you need, and what it costs.",
    render: (site) => <DownloadPage site={site} />,
  },
  {
    path: "/about/",
    title: "About | Kloster AI Studio",
    description:
      "Who makes Kloster AI Studio, how the guides are written, and how this site is paid for.",
    render: (site) => <AboutPage site={site} />,
  },
  {
    path: "/contact/",
    title: "Contact | Kloster AI Studio",
    description:
      "How to ask a question, report a bug or a security problem, or ask about your data.",
    render: (site) => <ContactPage site={site} />,
  },
  {
    path: "/privacy/",
    title: "Privacy policy | Kloster AI Studio",
    description:
      "What data this website and the desktop app use, how Google ads use cookies, and how to say no.",
    render: (site) => <PrivacyPage site={site} />,
    updated: (site) => site.privacyUpdated,
  },
  {
    path: "/terms/",
    title: "Terms of use | Kloster AI Studio",
    description: "The rules for using this website, its text, and its code examples.",
    render: (site) => <TermsPage site={site} />,
    updated: (site) => site.termsUpdated,
  },
];

export const notFoundPage: Page = {
  path: "/404.html",
  title: "Page not found | Kloster AI Studio",
  description: "This address does not lead to a page.",
  render: () => <NotFoundPage />,
};
