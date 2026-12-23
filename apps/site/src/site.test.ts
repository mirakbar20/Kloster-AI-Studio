import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { guides } from "./guides";
import { notFoundPage, pages } from "./pages";
import { renderSite } from "./render";
import { missingBeforeLaunch, siteConfig, type SiteConfig } from "./site";

const assets = { script: "/assets/client.js", styles: ["/assets/client.css"] };
const launched: SiteConfig = {
  ...siteConfig,
  url: "https://example.com",
  operatorName: "Example Person",
  contactEmail: "hello@example.com",
  hosting: { name: "Example Host", privacyUrl: "https://example.com/privacy" },
  adsensePublisherId: "pub-0000000000000000",
};
const unfilled: SiteConfig = {
  ...siteConfig,
  url: null,
  operatorName: null,
  contactEmail: null,
  hosting: null,
  adsensePublisherId: null,
  installerUrl: null,
};

function render(site: SiteConfig): Map<string, string> {
  return new Map(renderSite(assets, site).map(({ path, content }) => [path, content]));
}

const htmlOf = (files: Map<string, string>) =>
  [...files].filter(([path]) => path.endsWith(".html"));
const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replace(/\s+/g, " ");

describe("every page", () => {
  const files = render(launched);

  it("has its own title and description, one main heading, and the page language", () => {
    const all = [...pages, notFoundPage];
    expect(new Set(all.map((page) => page.title)).size).toBe(all.length);
    expect(new Set(all.map((page) => page.description)).size).toBe(all.length);

    for (const [path, html] of htmlOf(files)) {
      expect(html.match(/<h1[ >]/g), path).toHaveLength(1);
      expect(html, path).toContain('<html lang="en"');
    }
  });

  it("links only to pages and files that exist", () => {
    for (const [path, html] of htmlOf(files)) {
      for (const [, target] of html.matchAll(/(?:href|src|srcSet)="(\/[^"#]*)"/g)) {
        const exists =
          target.startsWith("/assets/") ||
          files.has(target.endsWith("/") ? `${target.slice(1)}index.html` : target.slice(1)) ||
          existsSync(fileURLToPath(new URL(`../public${target}`, import.meta.url)));
        expect(exists, `${path} links to ${target}`).toBe(true);
      }
    }
  });

  it("offers the privacy policy, the terms, and the contact page", () => {
    for (const [path, html] of htmlOf(files)) {
      for (const target of ["/privacy/", "/terms/", "/contact/"]) {
        expect(html, path).toContain(`href="${target}"`);
      }
    }
  });

  it("has guides with enough text to stand alone", () => {
    for (const guide of guides) {
      expect(guide.body.split(/\s+/).length, guide.slug).toBeGreaterThan(450);
    }
  });
});

describe("before launch", () => {
  const files = render(unfilled);

  it("names every missing value and accepts a complete configuration", () => {
    expect(missingBeforeLaunch(unfilled)).toHaveLength(5);
    expect(missingBeforeLaunch(launched)).toEqual([]);
    expect(missingBeforeLaunch({ ...launched, url: "https://example.com/" })).toHaveLength(1);
    expect(missingBeforeLaunch({ ...launched, url: "http://example.com" })).toHaveLength(1);
    expect(missingBeforeLaunch({ ...launched, contactEmail: "hello" })).toHaveLength(1);
    expect(missingBeforeLaunch({ ...launched, adsensePublisherId: "ca-pub-1" })).toHaveLength(1);
  });

  it("stays out of search engines and loads nothing from Google", () => {
    for (const [path, html] of htmlOf(files)) {
      expect(html, path).toContain('<meta name="robots" content="noindex"/>');
      expect(html, path).not.toContain("googlesyndication");
      expect(html, path).not.toContain("google-adsense-account");
    }
    expect(files.has("ads.txt")).toBe(false);
    expect(files.has("sitemap.xml")).toBe(false);
  });
});

describe("after launch", () => {
  const files = render(launched);

  it("identifies the AdSense account on every page and in ads.txt", () => {
    for (const [path, html] of htmlOf(files)) {
      expect(html, path).toContain(
        '<meta name="google-adsense-account" content="ca-pub-0000000000000000"/>',
      );
    }
    expect(files.get("ads.txt")).toBe(
      "google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0\n",
    );
  });

  it("loads ads only on guide pages", () => {
    const withAds = htmlOf(files)
      .filter(([, html]) => html.includes("adsbygoogle.js?client=ca-pub-0000000000000000"))
      .map(([path]) => path);
    expect(withAds).toEqual(guides.map((guide) => `guides/${guide.slug}/index.html`));
  });

  it("can be found, except for the error page", () => {
    expect(files.get("index.html")).toContain(
      '<link rel="canonical" href="https://example.com/"/>',
    );
    expect(files.get("index.html")).not.toContain("noindex");
    expect(files.get("404.html")).toContain("noindex");
    expect(files.get("robots.txt")).toContain("Sitemap: https://example.com/sitemap.xml");

    const sitemap = files.get("sitemap.xml") ?? "";
    expect(sitemap.match(/<loc>/g)).toHaveLength(pages.length);
    expect(sitemap).not.toContain("404");
  });

  it("publishes a privacy policy with everything that AdSense asks for", () => {
    const html = files.get("privacy/index.html") ?? "";
    const text = textOf(html);

    for (const statement of [
      "Third-party vendors, including Google, use cookies to serve ads based on your earlier visits to this website or other websites.",
      "Google's use of advertising cookies enables it and its partners to serve ads to you",
      "web beacons and IP addresses",
      "Example Person is responsible",
      "Last updated: 23 December 2026",
    ]) {
      expect(text).toContain(statement);
    }

    for (const target of [
      "https://myadcenter.google.com/",
      "https://www.google.com/settings/ads",
      "https://www.aboutads.info/choices/",
      "https://policies.google.com/technologies/partner-sites",
      "mailto:hello@example.com",
    ]) {
      expect(html).toContain(`href="${target}"`);
    }
  });
});
