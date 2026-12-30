import values from "../site.config.json";

export type SystemId = "windows" | "macos" | "linux";

/** The two ad places of a guide: between two of its sections and below its text. */
export type AdPlaceId = "middle" | "end";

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
  /** The number of the ad unit for each place. A place without a number is not on the page. */
  adsenseSlots: Record<AdPlaceId, string | null>;
  /** The public code that shows Google Search Console who owns the site. It has to stay on the first page. */
  googleSiteVerification?: string;
  /** Systems whose installers are in the newest release on GitHub and passed their tests. */
  installers: SystemId[];
  /** Systems whose installers carry a signature that Windows or macOS accepts. */
  signed: SystemId[];
  /** Shows the prices and the refund policy before the server is online, marked as not on sale yet. */
  showPlans: boolean;
  /** Whether the server gives models and sells credits. The privacy policy and the terms then cover both. */
  managedModels: boolean;
  /** The address of the server, such as https://api.example.com. Without models, it has only accounts. */
  accountServer: string | null;
  repositoryUrl: string;
  privacyUpdated: string;
  termsUpdated: string;
}

export const siteConfig = values as SiteConfig;

/** Whether there are pages with prices and refunds. */
export const hasPlans = (site: SiteConfig) => site.showPlans || site.managedModels;

/** Whether there is an account page. */
export const hasAccounts = (site: SiteConfig) => Boolean(site.accountServer);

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

  const slots = Object.values(site.adsenseSlots).filter((slot) => slot !== null);

  if (slots.some((slot) => !/^\d{10}$/.test(slot))) {
    missing.push(
      "adsenseSlots: the ten digits after data-ad-slot in the code of an ad unit, or null",
    );
  } else if (slots.length > 0 && !site.adsensePublisherId) {
    missing.push("adsensePublisherId: ad units need the ID of the account that they belong to");
  }

  if (
    (site.managedModels || site.accountServer !== null) &&
    (!isHttps(site.accountServer ?? "") ||
      new URL(site.accountServer!).origin !== site.accountServer)
  ) {
    missing.push("accountServer: the address of the server, such as https://api.example.com");
  }

  if (site.installers.length === 0) {
    missing.push(
      'installers: the systems in your published release, such as ["windows", "macos", "linux"]',
    );
  }

  return missing;
}
