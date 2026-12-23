import type { ReactNode } from "react";
import type { SiteConfig } from "../site";

const navigation = [
  { href: "/guides/", label: "Guides" },
  { href: "/download/", label: "Get the app" },
  { href: "/about/", label: "About" },
];

const footerLinks = [
  { href: "/guides/", label: "Guides" },
  { href: "/download/", label: "Get the app" },
  { href: "/about/", label: "About" },
  { href: "/contact/", label: "Contact" },
  { href: "/privacy/", label: "Privacy policy" },
  { href: "/terms/", label: "Terms" },
];

export const primaryButton =
  "inline-flex min-h-11 items-center rounded-lg bg-foreground px-5 text-[0.9375rem] font-medium text-background transition-colors hover:bg-foreground/85";
export const secondaryButton =
  "inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-surface-raised px-5 text-[0.9375rem] font-medium text-foreground transition-colors hover:bg-elevated";
export const textLink =
  "text-foreground underline decoration-ink-subtle underline-offset-4 transition-colors hover:decoration-foreground";

export function Container({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={`mx-auto w-full max-w-[72rem] px-5 sm:px-8 ${className}`}>{children}</div>;
}

export function Layout({
  site,
  path,
  children,
}: {
  site: SiteConfig;
  path: string;
  children: ReactNode;
}) {
  return (
    <>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-10 focus:rounded-lg focus:bg-elevated focus:px-4 focus:py-3"
      >
        Skip to content
      </a>
      <header className="border-b border-line">
        <Container className="flex min-h-16 flex-wrap items-center justify-between gap-x-6 py-2">
          <a href="/" className="flex min-h-11 items-center gap-2.5 font-semibold">
            <img src="/kloster-mark.svg" alt="" width="28" height="28" />
            Kloster AI Studio
          </a>
          <nav aria-label="Main" className="-mx-3 flex text-[0.9375rem]">
            {navigation.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                aria-current={path === href ? "page" : undefined}
                className="inline-flex min-h-11 items-center rounded-lg px-3 text-ink-muted transition-colors hover:text-foreground aria-[current=page]:text-foreground"
              >
                {label}
              </a>
            ))}
          </nav>
        </Container>
      </header>
      <main id="content">{children}</main>
      <footer className="mt-24 border-t border-line">
        <Container className="flex flex-col gap-6 py-10 text-sm text-ink-muted md:flex-row md:items-center md:justify-between">
          <p className="max-w-sm leading-6">
            Kloster AI Studio, a desktop app for coding with AI.
            {site.operatorName ? ` This site is run by ${site.operatorName}.` : null}
          </p>
          <nav aria-label="Footer">
            <ul className="-mx-3 flex flex-wrap md:justify-end">
              {footerLinks.map(({ href, label }) => (
                <li key={href}>
                  <a
                    href={href}
                    className="inline-flex min-h-11 items-center px-3 transition-colors hover:text-foreground"
                  >
                    {label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={site.repositoryUrl}
                  className="inline-flex min-h-11 items-center px-3 transition-colors hover:text-foreground"
                >
                  GitHub
                </a>
              </li>
            </ul>
          </nav>
        </Container>
      </footer>
    </>
  );
}

/** A page that is mostly text. */
export function TextPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Container className="pt-14 sm:pt-20">
      <h1 className="max-w-3xl text-balance text-3xl font-semibold tracking-tight sm:text-[2.75rem] sm:leading-[1.15]">
        {title}
      </h1>
      {intro ? (
        <div className="mt-5 max-w-[42rem] text-lg leading-8 text-ink-muted">{intro}</div>
      ) : null}
      <div className="prose mt-10">{children}</div>
    </Container>
  );
}
