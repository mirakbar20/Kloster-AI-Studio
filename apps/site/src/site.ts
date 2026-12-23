import values from "../site.config.json";

export type SystemId = "windows" | "macos" | "linux";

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
  /** Systems whose installers are in the newest release on GitHub and passed their tests. */
  installers: SystemId[];
  /** Systems whose installers carry a signature that Windows or macOS accepts. */
  signed: SystemId[];
  repositoryUrl: string;
  privacyUpdated: string;
  termsUpdated: string;
}

export const siteConfig = values as SiteConfig;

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

  if (site.adsensePublisherId !== null && !/^pub-\d{16}$/.test(site.adsensePublisherId)) {
    missing.push(
      "adsensePublisherId: the ID from your AdSense account, such as pub-0000000000000000, or null",
    );
  }

  if (site.installers.length === 0) {
    missing.push(
      'installers: the systems in your published release, such as ["windows", "macos", "linux"]',
    );
  }

  return missing;
}
