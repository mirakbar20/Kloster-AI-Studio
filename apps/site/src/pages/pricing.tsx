import {
  Container,
  pageTitle,
  secondaryButton,
  sectionTitle,
  textLink,
} from "../components/layout";
import { localPath, type Language } from "../languages";
import { PACK, PLANS } from "../plans";
import { hasAccounts, type SiteConfig } from "../site";
import { pricing } from "../text/pricing";

export function PricingPage({ site, language }: { site: SiteConfig; language: Language }) {
  const t = pricing[language];
  const { format } = new Intl.NumberFormat(language);
  const rows = [
    { name: t.free, price: t.freePrice, gives: t.freeGives },
    ...PLANS.map(({ name, price, credits }) => ({
      name,
      price: t.monthly(`$${price}`),
      gives: t.planGives(format(credits)),
    })),
    {
      name: t.pack(format(PACK.credits)),
      price: t.packPrice(`$${PACK.price}`),
      gives: t.packGives,
    },
  ];

  return (
    <Container className="pt-12 sm:pt-20">
      <h1 className={pageTitle}>{t.title}</h1>
      <p className="mt-6 max-w-[42rem] text-lg leading-8 text-ink-muted">{t.intro}</p>
      {hasAccounts(site) ? (
        <a className={`mt-8 ${secondaryButton}`} href={localPath(language, "/account/")}>
          {t.toAccount}
        </a>
      ) : (
        <p className="mt-6 max-w-[42rem] text-lg font-semibold leading-8">{t.soon}</p>
      )}

      <ul className="mt-12 divide-y divide-line-strong border-y border-foreground">
        {rows.map(({ name, price, gives }) => (
          <li
            key={name}
            className="grid gap-x-8 gap-y-2 py-6 md:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,4fr)] md:items-baseline"
          >
            <h2 className="font-display text-entry font-bold">{name}</h2>
            <p className="text-lg font-semibold">{price}</p>
            <p className="leading-7 text-ink-muted">{gives}</p>
          </li>
        ))}
      </ul>

      <h2 className={`mt-20 ${sectionTitle}`}>{t.howTitle}</h2>
      <ul className="mt-8 max-w-[42rem] list-disc space-y-3 pl-5 leading-7">
        {t.how.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="mt-8 flex flex-wrap gap-x-6 gap-y-3">
        {[
          { path: "/refunds/", label: t.refunds },
          { path: "/terms/", label: t.terms },
          { path: "/contact/", label: t.contact },
        ].map(({ path, label }) => (
          <a key={path} className={textLink} href={localPath(language, path)}>
            {label}
          </a>
        ))}
      </p>
    </Container>
  );
}
