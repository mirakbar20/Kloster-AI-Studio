import values from "../site.config.json";

export interface SiteConfig {
  /** Public address without a path, such as https://example.com. */
  url: string | null;
  /** The person or company that runs the site. Privacy law asks for a name. */
  operatorName: string | null;
  contactEmail: string | null;
  /** The company that serves the pages. It sees visitor IP addresses. */
  hosting: { name: string; privacyUrl: string } | null;
  /** The AdSense ID, such as pub-0000000000000000. Ads stay off without it. */
  adsensePublisherId: string | null;
  installerUrl: string | null;
  repositoryUrl: string;
  privacyUpdated: string;
  termsUpdated: string;
}

export const siteConfig: SiteConfig = values;

const isHttps = (value: string) => URL.canParse(value) && new URL(value).protocol === "https:";

/** What the owner still has to fill in before the site can go public. */
export function missingBeforeLaunch(site: SiteConfig = siteConfig): string[] {
  const missing: string[] = [];

  if (!site.url || !isHttps(site.url) || new URL(site.url).origin !== site.url) {
    missing.push("url: your own domain, such as https://example.com, without a slash at the end");
  }

  if (!site.operatorName?.trim()) {
    missing.push("operatorName: the person or company that runs the site");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(site.contactEmail ?? "")) {
    missing.push("contactEmail: a mailbox that somebody reads");
  }

  if (!site.hosting?.name || !isHttps(site.hosting.privacyUrl)) {
    missing.push("hosting: the name of the hosting company and its privacy page");
  }

  if (!/^pub-\d{16}$/.test(site.adsensePublisherId ?? "")) {
    missing.push(
      "adsensePublisherId: the ID from your AdSense account, such as pub-0000000000000000",
    );
  }

  return missing;
}

export function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
