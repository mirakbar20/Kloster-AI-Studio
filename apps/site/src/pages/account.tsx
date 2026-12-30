import { Container, pageTitle } from "../components/layout";
import type { Language } from "../languages";
import type { SiteConfig } from "../site";
import { account } from "../text/account";

/** Only a frame. `client/account.tsx` fills it, because the account comes from the server. */
export function AccountPage({ site, language }: { site: SiteConfig; language: Language }) {
  const t = account[language];

  return (
    <Container className="pt-12 sm:pt-20">
      <h1 className={pageTitle}>{t.title}</h1>
      <div
        className="mt-10"
        data-account={site.accountServer}
        data-accounts-only={site.managedModels ? undefined : ""}
      >
        <noscript>{t.needsScript}</noscript>
      </div>
    </Container>
  );
}
