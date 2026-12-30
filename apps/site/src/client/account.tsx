import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { createRoot } from "react-dom/client";
import { secondaryButton } from "../components/styles";
import { LANGUAGES, type Language } from "../languages";
import { account as texts } from "../text/account";
import {
  accountServer,
  paymentResult,
  signInProblem,
  type Account,
  type AccountServer,
  type Offers,
} from "./account-server";
import { CreditsView, PaymentsView } from "./account/money";
import { Overview } from "./account/overview";
import { errorText, nameOf, Problem, quietButton, type Texts } from "./account/parts";
import { ProfileView } from "./account/profile";
import { Devices, SettingsView } from "./account/settings";
import { SignIn } from "./account/sign-in";
import { UsageView } from "./account/usage";

const REFRESH_SECONDS = 5;
const REFRESHES = 24;
const PARTS = [
  "overview",
  "usage",
  "credits",
  "payments",
  "profile",
  "devices",
  "settings",
] as const;
type Part = (typeof PARTS)[number];
/** What is left without models and payments. */
const ACCOUNT_PARTS: readonly Part[] = ["profile", "devices", "settings"];

const partInAddress = () => PARTS.find((part) => location.hash === `#${part}`) ?? null;

/** The part of the page stands in the address, so that the back button and links work. */
function usePart(content: RefObject<HTMLDivElement | null>): Part | null {
  const [part, setPart] = useState(partInAddress);

  useEffect(() => {
    const change = () => {
      setPart(partInAddress());
      // A screen reader goes on with the new part, not with the menu.
      content.current?.focus({ preventScroll: true });
    };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, [content]);

  return part;
}

function Menu({ t, parts, view }: { t: Texts; parts: readonly Part[]; view: Part }) {
  return (
    <nav aria-label={t.menu} className="mb-10 md:mb-0">
      <ul className="flex flex-wrap gap-1 md:sticky md:top-24 md:flex-col">
        {parts.map((part) => (
          <li key={part}>
            <a
              href={`#${part}`}
              aria-current={part === view ? "page" : undefined}
              className="flex min-h-11 items-center px-3 transition-colors duration-100 hover:text-lime aria-[current]:bg-lime aria-[current]:text-background"
            >
              {t.parts[part]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function AccountPage({
  language,
  server,
  accountsOnly,
}: {
  language: Language;
  server: AccountServer;
  /** What the page says to somebody who is not signed in yet. Then the account itself decides. */
  accountsOnly: boolean;
}) {
  const t = texts[language];
  const [account, setAccount] = useState<Account | null>(null);
  const [offers, setOffers] = useState<Offers | null>(null);
  const [view, setView] = useState<"loading" | "signedOut" | "ready">("loading");
  const [problem, setProblem] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [refreshes, setRefreshes] = useState(0);
  const [cameBackWith] = useState(() => signInProblem(location.search));
  const content = useRef<HTMLDivElement>(null);
  const partWanted = usePart(content);
  const parts = account?.models ? PARTS : ACCOUNT_PARTS;
  const part = partWanted && parts.includes(partWanted) ? partWanted : parts[0];

  const signedOut = useCallback(() => {
    setAccount(null);
    setRefreshes(0);
    setView("signedOut");
  }, []);

  const load = useCallback(async () => {
    try {
      const found = await server.account();
      const sold = found.models ? await server.offers() : null;
      setAccount(found);
      setOffers(sold);
      setProblem(null);
      setView("ready");
    } catch (error) {
      if (nameOf(error) === "signed_out") {
        signedOut();
      } else {
        setProblem(nameOf(error));
      }
    }
  }, [server, signedOut]);

  useEffect(() => {
    const result = paymentResult(location.search);

    if (result) {
      setMessage(t[result]);
      setRefreshes(result === "paid" ? REFRESHES : 0);
      // The address holds the email and the number of the payment. They must not stay in the history.
      history.replaceState(null, "", location.pathname);
    } else if (cameBackWith) {
      history.replaceState(null, "", location.pathname + location.hash);
    }

    void load();
  }, [cameBackWith, load, t]);

  useEffect(() => {
    if (refreshes === 0 || view !== "ready") {
      return;
    }

    const timer = setTimeout(() => {
      void load().then(() => setRefreshes((left) => Math.max(0, left - 1)));
    }, REFRESH_SECONDS * 1_000);
    return () => clearTimeout(timer);
  }, [load, refreshes, view]);

  const signOut = async () => {
    try {
      await server.signOut();
      setMessage(null);
      signedOut();
    } catch (error) {
      setProblem(nameOf(error));
    }
  };

  const place = { t, language, server, onSignedOut: signedOut };
  const settings = {
    ...place,
    onSaved: load,
    onRemoved: () => {
      setMessage(t.removed);
      signedOut();
    },
  };

  return (
    <>
      <p role="status" className={message ? "mb-8 text-lg font-semibold" : undefined}>
        {message}
      </p>
      {problem ? (
        <div className="mb-8">
          <Problem>{errorText(t, problem)}</Problem>
          <button
            type="button"
            className={`mt-4 ${secondaryButton}`}
            onClick={() => {
              setProblem(null);
              void load();
            }}
          >
            {t.tryAgain}
          </button>
        </div>
      ) : null}
      {view === "loading" && !problem ? <p className="text-ink-muted">{t.loading}</p> : null}
      {view === "signedOut" ? (
        <SignIn
          t={t}
          language={language}
          server={server}
          firstProblem={cameBackWith}
          intro={accountsOnly ? t.accountsOnly.intro : t.intro}
          onSignedIn={async () => {
            setMessage(null);
            await load();
          }}
        />
      ) : null}
      {view === "ready" && account ? (
        <>
          <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-1">
            <p className="min-w-0 break-words">
              {t.signedInAs} <strong className="font-semibold">{account.email}</strong>
            </p>
            <button type="button" className={quietButton} onClick={() => void signOut()}>
              {t.signOut}
            </button>
          </div>
          <div className="gap-x-12 md:grid md:grid-cols-[13rem_minmax(0,1fr)]">
            <Menu t={t} parts={parts} view={part} />
            <div ref={content} tabIndex={-1} className="min-w-0 outline-none">
              {part === "overview" ? <Overview {...place} account={account} /> : null}
              {part === "usage" ? <UsageView {...place} /> : null}
              {part === "credits" && offers ? (
                <CreditsView {...place} account={account} offers={offers} />
              ) : null}
              {part === "payments" ? <PaymentsView {...place} /> : null}
              {part === "profile" ? (
                <ProfileView {...place} account={account} firstProblem={cameBackWith} />
              ) : null}
              {part === "devices" ? <Devices {...place} /> : null}
              {part === "settings" ? <SettingsView {...settings} account={account} /> : null}
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}

export function setUpAccount(place: HTMLElement): void {
  const language = LANGUAGES.find(({ id }) => id === document.documentElement.lang)?.id ?? "en";
  createRoot(place).render(
    <AccountPage
      language={language}
      server={accountServer(place.dataset.account ?? "")}
      accountsOnly={"accountsOnly" in place.dataset}
    />,
  );
}
