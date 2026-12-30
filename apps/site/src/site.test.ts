import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PACKAGES } from "../../../scripts/release/packages.mjs";
import { readDocument } from "./content";
import { guidesIn } from "./guides";
import { LANGUAGES, localPath, type Language } from "./languages";
import { paymentResult } from "./client/account-server";
import { accountPagesOf, notFoundPages, pages, pagesOf } from "./pages";
import { PACK, PLANS } from "./plans";
import { splitGuide } from "./pages/guides";
import { renderPath, renderSite } from "./render";
import { missingBeforeLaunch, siteConfig, type SiteConfig } from "./site";
import { common } from "./text/common";
import { whatsNew } from "./text/whats-new";
import { notesOf, releasedVersions, VERSIONS } from "./versions";

const assets = { script: "/assets/client.js", styles: ["/assets/client.css"] };
const languages = LANGUAGES.map(({ id }) => id);
const documents = ["about", "contact", "download", "privacy", "refunds", "terms"];
const launched: SiteConfig = {
  ...siteConfig,
  url: "https://example.com",
  operatorName: "Example Person",
  contactEmail: "hello@example.com",
  hosting: { name: "Example Host", privacyUrl: "https://example.com/privacy" },
  adsensePublisherId: "pub-0000000000000000",
  adsenseSlots: { middle: "1111111111", end: "2222222222" },
  installers: ["windows", "macos", "linux"],
  signed: [],
};
const withoutAccount: SiteConfig = {
  ...launched,
  adsensePublisherId: null,
  adsenseSlots: { middle: null, end: null },
};
const withServer: SiteConfig = {
  ...launched,
  managedModels: true,
  accountServer: "https://api.example.com",
};
const withAccounts: SiteConfig = { ...launched, accountServer: "https://api.example.com" };
const unfilled: SiteConfig = {
  ...siteConfig,
  url: null,
  operatorName: null,
  contactEmail: null,
  hosting: null,
  adsensePublisherId: null,
  adsenseSlots: { middle: null, end: null },
  installers: [],
  signed: [],
};

const rendered = new WeakMap<SiteConfig, ReadonlyMap<string, string>>();

/** Many tests look at the same site, so each one is rendered once. */
function render(site: SiteConfig): ReadonlyMap<string, string> {
  const known = rendered.get(site);
  if (known) return known;
  const files = new Map(renderSite(assets, site).map(({ path, content }) => [path, content]));
  rendered.set(site, files);
  return files;
}

const htmlOf = (files: ReadonlyMap<string, string>) =>
  [...files].filter(([path]) => path.endsWith(".html"));
const languageOf = (path: string): Language =>
  languages.find((id) => path.startsWith(`${id}/`)) ?? "en";
const pageIn = (files: ReadonlyMap<string, string>, language: Language, path: string) =>
  files.get(`${localPath(language, path).slice(1)}index.html`) ?? "";
const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replace(/\s+/g, " ");

describe.each([
  ["launched with ads", launched],
  ["launched without ads", withoutAccount],
  ["signed for Windows only", { ...launched, installers: ["windows"], signed: ["windows"] }],
  ["launched with the server", withServer],
  ["launched with accounts only", withAccounts],
  ["launched with prices before the server", { ...launched, showPlans: true }],
  ["not launched", unfilled],
] satisfies [string, SiteConfig][])("every page, %s", (_, site) => {
  const files = render(site);

  it("has one main heading, its language, and no unfilled text", () => {
    for (const [path, html] of htmlOf(files)) {
      expect(html.match(/<h1[ >]/g), path).toHaveLength(1);
      expect(html, path).toContain(`<html lang="${languageOf(path)}"`);
      expect(html, path).not.toMatch(/\{\{|\}\}|undefined|\[object/);
      expect(textOf(html), path).not.toMatch(/[а-яёa-z]\.\.(?!\.)/i);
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

  it("keeps the visitor in the language and offers the legal pages", () => {
    for (const [path, html] of htmlOf(files)) {
      const language = languageOf(path);

      for (const target of ["/privacy/", "/terms/", "/contact/"]) {
        expect(html, path).toContain(`href="${localPath(language, target)}"`);
      }

      const menu = html.indexOf(`<nav aria-label="${common[language].languageMenu}"`);
      expect(menu, path).toBeGreaterThan(-1);
      const switches = html.slice(menu, html.indexOf("</nav>", menu));
      expect(switches.match(/<a /g), path).toHaveLength(LANGUAGES.length);

      for (const [, target] of html.replace(switches, "").matchAll(/<a[^>]* href="(\/[^"]*)"/g)) {
        expect(languageOf(target.slice(1)), `${path} links to ${target}`).toBe(language);
      }
    }
  });
});

describe("the eleven languages", () => {
  it("have their own titles and descriptions", () => {
    for (const site of [withServer, withAccounts]) {
      const all = [...pagesOf(site), ...accountPagesOf(site), ...notFoundPages];
      expect(new Set(all.map((page) => page.title)).size).toBe(all.length);
      expect(new Set(all.map((page) => page.description)).size).toBe(all.length);
    }
  });

  it("have the same pages, headings, code, and links", () => {
    const names = [...documents, ...guidesIn("en").map(({ slug }) => `guides/${slug}`)];
    const outline = (language: Language, name: string) => {
      const { body } = readDocument(language, name);
      const outsideCode = body.replace(/```[\s\S]*?```/g, "");

      return {
        headings: outsideCode.match(/^#+ /gm),
        items: outsideCode.match(/^(?:- |\d\. |\|)/gm),
        conditions: body.match(/\{\{[^}]+\}\}/g)?.sort(),
        links: [...body.matchAll(/\]\(([^)]+)\)/g)].map(([, target]) => target).sort(),
        shell: body.match(/```bash[\s\S]*?```/g),
      };
    };

    for (const name of names) {
      const english = outline("en", name);
      for (const language of languages) {
        expect(outline(language, name), `${language} ${name}`).toEqual(english);
      }
    }
  });

  it("have no text file that no page shows", () => {
    for (const language of languages) {
      const folder = fileURLToPath(new URL(`content/${language}`, import.meta.url));
      const known = [...documents, ...guidesIn("en").map(({ slug }) => `guides/${slug}`)];
      const found = readdirSync(folder, { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".md"))
        .map((file) => file.replaceAll("\\", "/").replace(/\.md$/, ""));
      expect(found.sort()).toEqual(known.sort());
    }
  });

  it("use the right letters", () => {
    for (const [path, html] of [launched, withServer, withAccounts].flatMap((site) =>
      htmlOf(render(site)),
    )) {
      if (languageOf(path) === "uz") {
        const main = /<main.*<\/main>/s.exec(html)?.[0] ?? "";
        // Only the names of two buttons in Russian Windows are in Cyrillic.
        const text = main.replace(/Подробнее|Выполнить в любом случае/g, "");
        expect(text, path).not.toMatch(/[а-яё]/i);
        expect(textOf(main), path).not.toMatch(/[og]['‘’`]|[a-z]['’‘`][a-z]/i);
      } else if (languageOf(path) !== "ru") {
        expect(/<main.*<\/main>/s.exec(html)?.[0], path).not.toMatch(/[а-яё]/i);
      }
    }
  });

  it("have guides with enough text to stand alone", () => {
    for (const language of languages) {
      for (const guide of guidesIn(language)) {
        // Russian and Uzbek need fewer words for the same text, so this counts characters.
        // One Chinese, Japanese, or Korean character says as much as two or three letters.
        const enough = { zh: 1200, ja: 1500, ko: 1500 }[language as string] ?? 2800;
        expect(guide.body.length, `${language} ${guide.slug}`).toBeGreaterThan(enough);
      }
    }
  });

  it("show an error page in the language of the address", () => {
    for (const [path, language] of [
      ["/missing/", "en"],
      ["/ru/missing/", "ru"],
      ["/uz/guides/missing/", "uz"],
      ["/es/missing/", "es"],
      ["/tr/missing/", "tr"],
      ["/zh/guides/missing/", "zh"],
      ["/de/missing/", "de"],
      ["/fr/missing/", "fr"],
      ["/pt/missing/", "pt"],
      ["/ja/guides/missing/", "ja"],
      ["/ko/missing/", "ko"],
    ]) {
      const { found, content } = renderPath(path, assets);
      expect(found, path).toBe(false);
      expect(content, path).toContain(`<html lang="${language}"`);
    }
    expect(renderPath("/uz/", assets).found).toBe(true);
  });
});

describe("the page with the versions", () => {
  const folder = fileURLToPath(new URL("../../../docs/releases/notes", import.meta.url));

  it("knows every version that has notes, the newest first", () => {
    const files = readdirSync(folder).map((file) => file.replace(/\.md$/, ""));
    const newestFirst = files.sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
    expect(VERSIONS.map(({ version }) => version)).toEqual(newestFirst);
  });

  it("has a title and the same number of points in every language", () => {
    for (const { version } of VERSIONS) {
      const points = languages.map((language) => {
        expect(whatsNew[language].titles[version], `${language} ${version}`).toBeTruthy();
        return notesOf(version, language).match(/^- /gm)?.length ?? 0;
      });
      expect(new Set(points).size, version).toBe(1);
    }
  });

  it("shows only versions that are out", () => {
    const files = render(launched);

    for (const language of languages) {
      const html = pageIn(files, language, "/whats-new/");
      expect([...html.matchAll(/<article[^>]* id="v([^"]+)"/g)].map(([, id]) => id)).toEqual(
        releasedVersions.map(({ version }) => version),
      );
    }
  });
});

describe("the texts about the server and payments", () => {
  const companies = ["Render", "Resend", "OpenRouter", "Dodo Payments"];
  const untrue = {
    en: ["sends nothing to us", "To us: nothing"],
    ru: ["нам оно ничего не отправляет", "Нам: ничего"],
    uz: ["bizga hech narsa yubormaydi", "Bizga: hech narsa"],
    es: ["no nos envía nada", "A nosotros: nada"],
    tr: ["bize hiçbir şey göndermez", "Bize: hiçbir şey"],
    zh: ["也不向我们发送任何内容", "发给我们：什么都没有"],
    de: ["sendet uns nichts", "An uns: nichts"],
    fr: ["ne nous envoie rien", "À nous: rien"],
    pt: ["não envia nada para nós", "Para nós: nada"],
    ja: ["私たちには何も送信しません", "私たちへ: 何も送られません"],
    ko: ["저희에게 아무것도 보내지 않습니다", "저희에게: 아무것도 보내지 않습니다"],
  };
  const legal = (files: ReadonlyMap<string, string>, language: Language, path: string) =>
    textOf(/<main.*<\/main>/s.exec(pageIn(files, language, path))?.[0] ?? "").replace(
      / +([:：])/g,
      "$1",
    );

  it("stay hidden while the server is not online", () => {
    const files = render({ ...launched, managedModels: false });
    expect(siteConfig.managedModels).toBe(false);

    for (const language of languages) {
      for (const path of ["/privacy/", "/terms/"]) {
        const text = legal(files, language, path);
        for (const company of companies) {
          expect(text, `${language} ${path}`).not.toContain(company);
        }
      }
      for (const sentence of untrue[language]) {
        expect(legal(files, language, "/privacy/"), language).toContain(sentence);
      }
    }
  });

  it("speak only of the account when the server has no models", () => {
    const files = render(withAccounts);

    for (const language of languages) {
      const policy = legal(files, language, "/privacy/");
      for (const company of ["Vercel", "Neon", "Databricks", "Resend"]) {
        expect(policy, language).toContain(company);
      }
      for (const wrong of [
        ...untrue[language],
        "Render",
        "Cloudflare",
        "OpenRouter",
        "Dodo Payments",
      ]) {
        expect(policy, language).not.toContain(wrong);
      }
      const terms = legal(files, language, "/terms/");
      expect(terms, language).toMatch(/16/);
      expect(terms, language).not.toContain("Dodo Payments");

      const guide = "/guides/what-leaves-your-computer/";
      const before = textOf(pageIn(render(launched), language, guide));
      const after = textOf(pageIn(files, language, guide));
      expect(after, language).not.toBe(before);
      expect(after, language).toMatch(/IP/);
    }
  });

  it("name every company that gets data, and replace what is no longer true", () => {
    const files = render(withServer);

    for (const language of languages) {
      const policy = legal(files, language, "/privacy/");
      for (const company of [...companies, "Cloudflare"]) {
        expect(policy, language).toContain(company);
      }
      for (const sentence of untrue[language]) {
        expect(policy, language).not.toContain(sentence);
      }
      expect(legal(files, language, "/terms/"), language).toMatch(/\b14\b/);
    }
  });
});

describe("the prices", () => {
  const announced = { ...launched, showPlans: true };

  it("are the ones that the server charges", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../../server/src/kloster_server/plans.py", import.meta.url)),
      "utf8",
    );
    const number = (name: string) =>
      Number(new RegExp(`^${name} = ([\\d_]+)`, "m").exec(source)?.[1].replaceAll("_", ""));
    const inCredits = (micros: number) => micros / number("CREDIT");
    const sold = [
      ...source.matchAll(/Plan\("\w+", "(\w+)", (\d+) \* DOLLAR, (\d+) \* DOLLAR\)/g),
    ].map(([, name, price, value]) => ({
      name,
      price: Number(price),
      credits: inCredits(Number(value) * number("DOLLAR")),
    }));
    expect(PLANS).toEqual(sold);
    expect(PACK).toEqual({
      price: number("PACK_PRICE"),
      credits: inCredits(number("PACK_VALUE") * number("DOLLAR")),
    });
  });

  it("make every plan a better offer than the pack", () => {
    for (const { name, price, credits } of PLANS) {
      expect(price / credits, name).toBeLessThan(PACK.price / PACK.credits);
    }
  });

  it("stay hidden until the owner shows them", () => {
    expect(siteConfig.showPlans).toBe(false);
    for (const [path, html] of htmlOf(render({ ...launched, showPlans: false }))) {
      expect(path).not.toMatch(/pricing|refunds/);
      expect(html, path).not.toMatch(/\/pricing\/|\/refunds\//);
    }
  });

  it("name what a plan holds in credits, and dollars only as the price", () => {
    const files = render(announced);
    const prices = [0, ...PLANS.map(({ price }) => price), PACK.price].map((price) => `$${price}`);

    for (const language of languages) {
      const shown = textOf(pageIn(files, language, "/pricing/")).match(/\$\d+/g);
      expect([...new Set(shown)], language).toEqual(prices);
    }
  });

  it("can be shown before the sale, and say so", () => {
    const soon = {
      en: "not on sale yet",
      ru: "пока не продаются",
      uz: "hali sotilmayapti",
      es: "aún no están a la venta",
      tr: "henüz satışta değil",
      zh: "还没有开售",
      de: "werden noch nicht verkauft",
      fr: "ne sont pas encore en vente",
      pt: "ainda não estão à venda",
      ja: "まだ販売していません",
      ko: "아직 판매하지 않습니다",
    };
    const before = render(announced);
    const after = render(withServer);

    for (const language of languages) {
      for (const path of ["/pricing/", "/refunds/"]) {
        expect(textOf(pageIn(before, language, path)), path).toContain(soon[language]);
        expect(pageIn(before, language, path), path).not.toContain("/account/");
        expect(textOf(pageIn(after, language, path)), path).not.toContain(soon[language]);
        expect(textOf(pageIn(after, language, path)), path).toMatch(/\b14\b/);
      }
      expect(pageIn(before, language, "/terms/")).toContain(
        `href="${localPath(language, "/refunds/")}"`,
      );
      expect(pageIn(after, language, "/pricing/")).toContain(
        `href="${localPath(language, "/account/")}"`,
      );
    }
    expect(before.get("sitemap.xml")).toContain("<loc>https://example.com/ru/pricing/</loc>");
    expect(missingBeforeLaunch(announced)).toEqual([]);
  });
});

describe("the account page", () => {
  it("is there only when the server is online", () => {
    for (const site of [launched, { ...withServer, accountServer: null }]) {
      for (const [path, html] of htmlOf(render(site))) {
        expect(path).not.toContain("account/");
        // A policy without the page must not lead to it. Without an address the site cannot launch.
        if (site.accountServer !== null || !site.managedModels) {
          expect(html, path).not.toContain("/account/");
        }
      }
    }
    expect(missingBeforeLaunch(withServer)).toEqual([]);
    expect(missingBeforeLaunch(withAccounts)).toEqual([]);
    const wrong = { ...withAccounts, accountServer: "http://api.example.com" };
    expect(missingBeforeLaunch(wrong)).toHaveLength(1);
    for (const accountServer of [null, "http://api.example.com", "https://api.example.com/v1"]) {
      expect(missingBeforeLaunch({ ...withServer, accountServer })).toHaveLength(1);
    }
  });

  it("promises no plan or credits when the server has only accounts", () => {
    for (const language of languages) {
      const html = pageIn(render(withAccounts), language, "/account/");
      expect(html).toContain("data-accounts-only");
      expect(pageIn(render(withServer), language, "/account/")).not.toContain("data-accounts-only");
      expect(html).toContain('<meta name="robots" content="noindex"/>');
    }
  });

  it("talks only to the server, shows no ads, and stays out of search engines", () => {
    const files = render(withServer);

    for (const language of languages) {
      const html = pageIn(files, language, "/account/");
      expect(html).toContain('data-account="https://api.example.com"');
      expect(html).toContain("connect-src https://api.example.com");
      expect(html).toContain('<meta name="robots" content="noindex"/>');
      expect(html).not.toContain("adsbygoogle");
      expect(pageIn(files, language, "/")).toContain(`href="${localPath(language, "/account/")}"`);
      expect(pageIn(files, language, "/")).not.toContain("Content-Security-Policy");
    }
    expect(files.get("sitemap.xml")).not.toContain("account");
  });

  it("reads how a payment ended", () => {
    expect(paymentResult("")).toBeNull();
    expect(paymentResult("?payment_id=pay_1&status=succeeded")).toBe("paid");
    expect(paymentResult("?subscription_id=sub_1&status=active")).toBe("paid");
    expect(paymentResult("?payment_id=pay_1&status=failed")).toBe("notPaid");
  });
});

describe("downloads", () => {
  const latest = `${siteConfig.repositoryUrl}/releases/latest/download/`;

  it("lead to the files that the release workflow publishes", () => {
    const files = render(launched);
    // The app itself uses the archives to update on macOS.
    const names = PACKAGES.map(({ name }) => name)
      .filter((name) => !name.endsWith(".tar.gz"))
      .sort();

    for (const language of languages) {
      for (const path of ["/", "/download/"]) {
        const found = [...pageIn(files, language, path).matchAll(/href="([^"]+)"/g)]
          .map(([, target]) => target)
          .filter((target) => target.startsWith(latest) && !target.endsWith("SHA256SUMS"));
        expect([...new Set(found)].sort(), `${language} ${path}`).toEqual(
          names.map((name) => `${latest}${name}`),
        );
      }
    }
  });

  it("offer nothing before the first version", () => {
    for (const [path, html] of htmlOf(render(unfilled))) {
      expect(html, path).not.toContain(latest);
      expect(html, path).not.toContain("data-download");
    }
  });

  it("explain the warning only for systems without a signature", () => {
    const page = (site: SiteConfig) => textOf(pageIn(render(site), "en", "/download/"));
    expect(page(launched)).toContain("Run anyway");
    expect(page(launched)).toContain("Open Anyway");

    const signed = page({ ...launched, signed: ["windows", "macos"] });
    expect(signed).not.toContain("Run anyway");
    expect(signed).not.toContain("Open Anyway");
    expect(signed).toContain("chmod +x");
  });
});

describe("before launch", () => {
  const files = render(unfilled);

  it("names every missing value and accepts a complete configuration", () => {
    expect(missingBeforeLaunch(unfilled)).toHaveLength(5);
    expect(missingBeforeLaunch(launched)).toEqual([]);
    expect(missingBeforeLaunch(withoutAccount)).toEqual([]);
    expect(missingBeforeLaunch({ ...launched, url: "https://example.com/" })).toHaveLength(1);
    expect(missingBeforeLaunch({ ...launched, url: "http://example.com" })).toHaveLength(1);
    expect(missingBeforeLaunch({ ...launched, contactEmail: "hello" })).toHaveLength(1);
    expect(missingBeforeLaunch({ ...launched, adsensePublisherId: "ca-pub-1" })).toHaveLength(1);
    expect(
      missingBeforeLaunch({ ...launched, adsenseSlots: { middle: "1", end: null } }),
    ).toHaveLength(1);
    expect(missingBeforeLaunch({ ...launched, adsensePublisherId: null })).toHaveLength(1);
    expect(missingBeforeLaunch({ ...launched, installers: [] })).toHaveLength(1);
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

  it("loads ads only on guide pages in languages that AdSense supports", () => {
    const withAds = htmlOf(files)
      .filter(([, html]) => html.includes("adsbygoogle.js?client=ca-pub-0000000000000000"))
      .map(([path]) => path);
    const slugs = guidesIn("en").map(({ slug }) => slug);
    expect(withAds.sort()).toEqual(
      [
        ...slugs.map((slug) => `guides/${slug}/index.html`),
        ...slugs.map((slug) => `ru/guides/${slug}/index.html`),
      ].sort(),
    );
  });

  it("has two ad places in a guide, and none in other languages or without an account", () => {
    const places = (html: string) =>
      [...html.matchAll(/data-ad-slot="(\d+)"/g)].map(([, id]) => id);
    const path = `/guides/${guidesIn("en")[0].slug}/`;

    expect(places(pageIn(files, "en", path))).toEqual(["1111111111", "2222222222"]);
    expect(places(pageIn(files, "ru", path))).toEqual(["1111111111", "2222222222"]);
    for (const language of languages.filter((id) => id !== "en" && id !== "ru")) {
      expect(places(pageIn(files, language, path)), language).toEqual([]);
    }
    expect(places(pageIn(files, "en", "/"))).toEqual([]);
    expect(places(pageIn(files, "en", "/download/"))).toEqual([]);
    expect(places(pageIn(render(withoutAccount), "en", path))).toEqual([]);
  });

  it("splits a guide before a section and loses nothing", () => {
    for (const language of languages) {
      for (const { body, slug } of guidesIn(language)) {
        const [start, rest] = splitGuide(body);
        expect(start + rest, slug).toBe(body);
        expect(rest.startsWith("## "), slug).toBe(true);
        expect(start.trim(), slug).not.toBe("");
      }
    }
    expect(splitGuide("a\n```\n## code\n```\n")[1]).toBe("");
  });

  it("can be found in every language, except for the error pages", () => {
    const russian = files.get("ru/guides/index.html") ?? "";
    expect(russian).toContain('<link rel="canonical" href="https://example.com/ru/guides/"/>');
    expect(russian).not.toContain("noindex");

    for (const [language, address] of [
      ["en", "https://example.com/guides/"],
      ["ru", "https://example.com/ru/guides/"],
      ["uz", "https://example.com/uz/guides/"],
      ["es", "https://example.com/es/guides/"],
      ["tr", "https://example.com/tr/guides/"],
      ["zh", "https://example.com/zh/guides/"],
      ["de", "https://example.com/de/guides/"],
      ["fr", "https://example.com/fr/guides/"],
      ["pt", "https://example.com/pt/guides/"],
      ["ja", "https://example.com/ja/guides/"],
      ["ko", "https://example.com/ko/guides/"],
      ["x-default", "https://example.com/guides/"],
    ]) {
      expect(russian).toContain(`<link rel="alternate" hrefLang="${language}" href="${address}"/>`);
    }

    for (const path of [
      "404.html",
      "ru/404.html",
      "uz/404.html",
      "es/404.html",
      "tr/404.html",
      "zh/404.html",
      "de/404.html",
      "fr/404.html",
      "pt/404.html",
      "ja/404.html",
      "ko/404.html",
    ]) {
      expect(files.get(path)).toContain("noindex");
      expect(files.get(path)).not.toContain('rel="alternate"');
    }

    expect(files.get("robots.txt")).toContain("Sitemap: https://example.com/sitemap.xml");
    const sitemap = files.get("sitemap.xml") ?? "";
    expect(sitemap.match(/<loc>/g)).toHaveLength(pages.length);
    expect(sitemap).toContain("<loc>https://example.com/uz/privacy/</loc>");
    expect(sitemap).not.toContain("404");
  });

  it("tells search engines on the first page what the site and the app are called", () => {
    const dataOf = (html: string) =>
      [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(
        ([, json]) => JSON.parse(json)["@graph"],
      );
    const [english] = dataOf(files.get("index.html") ?? "");
    const [russian] = dataOf(files.get("ru/index.html") ?? "");

    expect(english).toMatchObject([
      { "@type": "WebSite", name: "Kloster AI Studio", url: "https://example.com/" },
      { "@type": "SoftwareApplication", offers: { price: 0 } },
    ]);
    expect(russian).toMatchObject([
      { "@type": "SoftwareApplication", downloadUrl: "https://example.com/ru/download/" },
    ]);
    expect(dataOf(files.get("guides/index.html") ?? "")).toEqual([]);
    expect(dataOf(render(unfilled).get("index.html") ?? "")).toEqual([]);
  });

  it("shows the code of Search Console only on the first page", () => {
    const verified = render({ ...launched, googleSiteVerification: "code" });
    const tag = '<meta name="google-site-verification" content="code"/>';

    expect([...verified].filter(([, html]) => html.includes(tag)).map(([path]) => path)).toEqual([
      "index.html",
    ]);
  });

  it("publishes a privacy policy with everything that AdSense asks for", () => {
    const text = textOf(pageIn(files, "en", "/privacy/"));

    for (const statement of [
      "Third-party vendors, including Google, use cookies to serve ads based on your earlier visits to this website or other websites.",
      "Google's use of advertising cookies enables it and its partners to serve ads to you",
      "web beacons and IP addresses",
      "described here: Example Person.",
      "Last updated: 30 December 2026",
    ]) {
      expect(text).toContain(statement);
    }

    for (const language of languages) {
      for (const target of [
        "https://myadcenter.google.com/",
        "https://www.google.com/settings/ads",
        "https://www.aboutads.info/choices/",
        "https://policies.google.com/technologies/partner-sites",
        "mailto:hello@example.com",
      ]) {
        expect(pageIn(files, language, "/privacy/"), language).toContain(`href="${target}"`);
      }
    }
  });

  it("does not speak of ads on a site without ads", () => {
    const withoutAds = render(withoutAccount);

    for (const language of languages) {
      const html = pageIn(withoutAds, language, "/privacy/");
      expect(html, language).not.toMatch(/AdSense|CCPA|myadcenter/);
      expect(html, language).toContain("GitHub");
    }
  });
});
