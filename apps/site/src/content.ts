import type { Language } from "./languages";
import { hasPlans, type SiteConfig } from "./site";

const sources = import.meta.glob<string>("./content/**/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

export interface TextDocument {
  title: string;
  description: string;
  body: string;
}

export function readDocument(language: Language, name: string): TextDocument {
  const file = `content/${language}/${name}.md`;
  const [, title, description, body] =
    /^---\ntitle: (.+)\ndescription: (.+)\n---\n\n([\s\S]+)$/.exec(sources[`./${file}`] ?? "") ??
    [];

  if (!title || !description || !body) {
    throw new Error(`${file} is missing, or it does not start with a title and a description.`);
  }

  return { title, description, body };
}

const placeholders: Record<Language, { operator: string; email: string; host: string }> = {
  en: {
    operator: "the maintainer of Kloster AI Studio",
    email: "*(the email address will be added before this site goes public)*",
    host: "our hosting provider",
  },
  ru: {
    operator: "автор Kloster AI Studio",
    email: "*(адрес почты появится до открытия сайта)*",
    host: "наш хостинг",
  },
  uz: {
    operator: "Kloster AI Studio muallifi",
    email: "*(pochta manzili sayt ochilishidan oldin qoʻshiladi)*",
    host: "xosting kompaniyamiz",
  },
  es: {
    operator: "el autor de Kloster AI Studio",
    email: "*(la dirección de correo se añadirá antes de publicar el sitio)*",
    host: "nuestro proveedor de alojamiento",
  },
  tr: {
    operator: "Kloster AI Studio geliştiricisi",
    email: "*(e-posta adresi site yayına girmeden önce eklenecek)*",
    host: "barındırma sağlayıcımız",
  },
  zh: {
    operator: "Kloster AI Studio 的作者",
    email: "*（网站公开前会补上邮箱地址）*",
    host: "我们的托管服务商",
  },
};

/**
 * Fills in what only the owner knows: `{{email}}` becomes the address, and the text between
 * `{{#ads}}` and `{{/ads}}` stays only while the site shows ads.
 */
export function fillIn(text: string, site: SiteConfig, language: Language): string {
  const missing = placeholders[language];
  const published = site.installers.length > 0;
  const unsigned = (system: "windows" | "macos") =>
    site.installers.includes(system) && !site.signed.includes(system);
  const conditions: Record<string, boolean> = {
    ads: site.adsensePublisherId !== null,
    "no-ads": site.adsensePublisherId === null,
    published,
    unpublished: !published,
    "windows-unsigned": unsigned("windows"),
    "macos-unsigned": unsigned("macos"),
    linux: site.installers.includes("linux"),
    plans: hasPlans(site),
    "no-plans": !hasPlans(site),
    server: site.managedModels,
    "no-server": !site.managedModels,
  };
  const values: Record<string, string> = {
    operator: site.operatorName ?? missing.operator,
    email: site.contactEmail
      ? `[${site.contactEmail}](mailto:${site.contactEmail})`
      : missing.email,
    host: site.hosting ? `[${site.hosting.name}](${site.hosting.privacyUrl})` : missing.host,
    repository: site.repositoryUrl,
  };
  const known = <Value>(list: Record<string, Value>, name: string): Value => {
    if (!(name in list)) {
      throw new Error(`Unknown placeholder: ${name}`);
    }

    return list[name];
  };

  // Conditions can stand inside each other.
  const choose = (part: string): string =>
    part.replace(
      /\{\{#([a-z-]+)\}\}\n?([\s\S]*?)\{\{\/\1\}\}\n?/g,
      (_, name: string, inner: string) => (known(conditions, name) ? choose(inner) : ""),
    );

  return choose(text).replace(/\{\{([#/a-z-]+)\}\}/g, (_, name: string) => known(values, name));
}
