import { localPath } from "./languages";
import type { Page } from "./pages";
import type { SiteConfig, SystemId } from "./site";
import { releasedVersions } from "./versions";

const NAME = "Kloster AI Studio";
const SYSTEMS: Record<SystemId, string> = { windows: "Windows", macos: "macOS", linux: "Linux" };

/**
 * Tells search engines the name of the site and that it belongs to an app, because other products
 * have similar names. Google reads the name of a site only from its first page.
 */
export function structuredData(page: Page, site: SiteConfig): string | null {
  if (!site.url || page.path !== "/") {
    return null;
  }

  const address = (path: string) => new URL(path, site.url!).href;
  const app = {
    "@type": "SoftwareApplication",
    "@id": address("/#app"),
    name: NAME,
    description: page.description,
    url: address(localPath(page.language, "/")),
    image: address("/images/share.png"),
    applicationCategory: "DeveloperApplication",
    operatingSystem: site.installers.map((id) => SYSTEMS[id]).join(", "),
    softwareVersion: releasedVersions[0].version,
    downloadUrl: address(localPath(page.language, "/download/")),
    offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
    sameAs: [site.repositoryUrl],
  };
  const website = {
    "@type": "WebSite",
    "@id": address("/#website"),
    name: NAME,
    alternateName: ["Kloster AI", "Kloster"],
    url: address("/"),
  };

  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": page.language === "en" ? [website, app] : [app],
  }).replaceAll("<", "\\u003c");
}
