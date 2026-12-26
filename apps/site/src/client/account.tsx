import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { primaryButton, secondaryButton, sectionTitle, textLink } from "../components/styles";
import { LANGUAGES, localPath, type Language } from "../languages";
import { account as texts } from "../text/account";
import {
  accountServer,
  paymentResult,
  Refused,
  type Account,
  type AccountServer,
  type Offers,
} from "./account-server";

const CREDIT = 1_000;
const REFRESH_SECONDS = 5;
const REFRESHES = 24;

type Texts = (typeof texts)[Language];

const field =
  "min-h-11 w-full min-w-0 flex-1 basis-60 rounded-lg border border-line-strong bg-surface px-4 text-base text-foreground";
const quietButton =
  "inline-flex min-h-11 items-center rounded-lg px-3 -mx-3 text-foreground underline decoration-ink-subtle underline-offset-4 transition-colors hover:decoration-foreground disabled:opacity-60";
const waiting = "disabled:cursor-default disabled:opacity-60";

function formats(language: Language) {
  const { locale } = LANGUAGES.find(({ id }) => id === language)!;
  const dollars = (value: number, digits: number) =>
    value.toLocaleString(locale, {
      style: "currency",
      currency: "USD",
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });

  return {
    number: (value: number) => value.toLocaleString(locale),
    date: (value: string | null) =>
      value
        ? new Date(value).toLocaleDateString(locale, {
            day: "numeric",
            month: "long",
            year: "numeric",
          })
        : "",
    /** Rounded up, so that it never promises too little. */
    price: (micros: number) => {
      const digits = micros > 0 && micros < 10_000 ? 3 : 2;
      const step = 10 ** (6 - digits);
      return dollars((Math.ceil(micros / step) * step) / 1_000_000, digits);
    },
    /** Rounded down. */
    balance: (micros: number) => dollars(Math.floor(micros / 10_000) / 100, 2),
  };
}

const planName = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);
const nameOf = (problem: unknown) => (problem instanceof Refused ? problem.message : "other");
const errorText = (t: Texts, name: string) =>
  name in t.errors ? t.errors[name as keyof Texts["errors"]] : t.errors.other;

function Section({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-x-8 gap-y-6 border-t border-foreground py-10 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div>
        <h2 className={sectionTitle}>{title}</h2>
        {detail ? <p className="mt-3 max-w-sm leading-7 text-ink-muted">{detail}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-4 text-danger">
      {children}
    </p>
  );
}

function SignIn({
  t,
  language,
  server,
  onSignedIn,
}: {
  t: Texts;
  language: Language;
  server: AccountServer;
  onSignedIn: () => Promise<void>;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();

    if (busy) {
      return;
    }

    setBusy(true);
    setProblem(null);

    try {
      if (sentTo === null) {
        await server.sendCode(email.trim(), language);
        setSentTo(email.trim());
      } else {
        await server.signIn(sentTo, code.trim());
        await onSignedIn();
      }
    } catch (error) {
      setProblem(nameOf(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t.signInTitle} detail={t.signInDetail}>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <p role="status" className={sentTo === null ? undefined : "mb-5 break-words"}>
          {sentTo === null ? null : t.codeSent(sentTo)}
        </p>
        <label htmlFor={id} className="font-semibold">
          {sentTo === null ? t.email : t.code}
        </label>
        <div className="mt-2 flex max-w-xl flex-wrap gap-3">
          {sentTo === null ? (
            <input
              key="email"
              id={id}
              className={field}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          ) : (
            <input
              key="code"
              id={id}
              className={field}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          )}
          <button
            type="submit"
            className={`${primaryButton} ${waiting}`}
            disabled={busy || !(sentTo === null ? email : code).trim()}
          >
            {sentTo === null ? t.getCode : t.signIn}
          </button>
        </div>
        {problem ? <Problem>{errorText(t, problem)}</Problem> : null}
        {sentTo === null ? null : (
          <button
            type="button"
            className={`mt-3 ${quietButton}`}
            disabled={busy}
            onClick={() => {
              setSentTo(null);
              setCode("");
              setProblem(null);
            }}
          >
            {t.otherEmail}
          </button>
        )}
        <p className="mt-6 max-w-xl leading-7 text-ink-muted">
          {t.accept}{" "}
          <a className={textLink} href={localPath(language, "/terms/")}>
            {t.terms}
          </a>
          ,{" "}
          <a className={textLink} href={localPath(language, "/privacy/")}>
            {t.privacy}
          </a>
        </p>
      </form>
    </Section>
  );
}

function Balance({ t, language, account }: { t: Texts; language: Language; account: Account }) {
  const format = formats(language);
  const { free, paid, pack } = account.credits;
  const parts = [
    [t.paidBalance, format.balance(paid - pack)],
    [t.freeBalance, format.balance(free)],
    ...(pack > 0 ? [[t.credits, format.number(Math.floor(pack / CREDIT))]] : []),
  ];

  return (
    <Section title={t.balance} detail={t.balanceDetail}>
      <dl className="flex flex-wrap gap-x-12 gap-y-5">
        {parts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-ink-muted">{name}</dt>
            <dd className="font-display text-section font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function Plans({
  t,
  language,
  server,
  account,
  offers,
  onSignedOut,
}: {
  t: Texts;
  language: Language;
  server: AccountServer;
  account: Account;
  offers: Offers;
  onSignedOut: () => void;
}) {
  const format = formats(language);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { subscription, plan, credits } = account;
  const hasPaid = subscription !== null || plan !== "free" || credits.pack > 0;

  const open = async (page: Promise<string>) => {
    setBusy(true);
    setProblem(null);

    try {
      location.assign(await page);
    } catch (error) {
      if (nameOf(error) === "signed_out") {
        onSignedOut();
      } else {
        setProblem(nameOf(error));
      }
    } finally {
      setBusy(false);
    }
  };

  let state = t.freePlan;

  if (subscription && subscription.status !== "active") {
    state = t.planUnpaid(planName(subscription.plan));
  } else if (subscription) {
    const say = subscription.ends ? t.planEnds : t.planRenews;
    state = say(planName(subscription.plan), format.date(subscription.next_payment));
  } else if (plan !== "free") {
    state = t.planEnds(planName(plan), format.date(account.plan_until));
  }

  const rows = [
    ...offers.plans
      .filter(({ price }) => price > 0)
      .map((offer) => ({
        id: offer.id,
        name: offer.name,
        price: t.monthly(format.price(offer.price)),
        detail: t.planGives(format.price(offer.credits)),
        canBuy: subscription === null,
      })),
    {
      id: "pack",
      name: t.pack(format.number(offers.pack.credits)),
      price: format.price(offers.pack.price),
      detail: t.packGives,
      canBuy: true,
    },
  ];

  return (
    <Section title={t.plans} detail={account.payments ? t.plansDetail : undefined}>
      <p className="text-lg font-semibold">{state}</p>
      {account.payments ? (
        <>
          {hasPaid ? (
            <button
              type="button"
              className={`mt-1 ${quietButton}`}
              disabled={busy}
              onClick={() => void open(server.portal(language))}
            >
              {t.manage}
            </button>
          ) : null}
          <ul className="mt-5 divide-y divide-line-strong border-y border-line-strong">
            {rows.map(({ id, name, price, detail, canBuy }) => (
              <li key={id} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-semibold">
                    {name} · {price}
                  </p>
                  <p className="leading-7 text-ink-muted">{detail}</p>
                </div>
                {canBuy ? (
                  <button
                    type="button"
                    className={`${secondaryButton} ${waiting}`}
                    aria-label={t.buyName(name)}
                    disabled={busy}
                    onClick={() => void open(server.checkout(id, language))}
                  >
                    {t.buy}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {subscription ? <p className="mt-4 leading-7 text-ink-muted">{t.changePlan}</p> : null}
        </>
      ) : (
        <p className="mt-2 leading-7 text-ink-muted">{t.errors.payments_off}</p>
      )}
      {problem ? <Problem>{errorText(t, problem)}</Problem> : null}
    </Section>
  );
}

function Spending({ t, language, account }: { t: Texts; language: Language; account: Account }) {
  const format = formats(language);

  return (
    <Section title={t.spending} detail={t.spendingDetail}>
      {account.month.length === 0 ? (
        <p className="text-ink-muted">{t.noSpending}</p>
      ) : (
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-line-strong text-ink-muted">
              <th className="pb-2 pr-4 font-normal">{t.model}</th>
              <th className="pb-2 pr-4 text-right font-normal">{t.requests}</th>
              <th className="pb-2 text-right font-normal">{t.cost}</th>
            </tr>
          </thead>
          <tbody>
            {account.month.map(({ model, requests, cost }) => (
              <tr key={model} className="border-b border-line-strong align-top">
                <td className="py-3 pr-4 [overflow-wrap:anywhere]">{model}</td>
                <td className="py-3 pr-4 text-right tabular-nums">{format.number(requests)}</td>
                <td className="whitespace-nowrap py-3 text-right tabular-nums">
                  {format.price(cost)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

function Remove({
  t,
  language,
  server,
  account,
  onRemoved,
  onSignedOut,
}: {
  t: Texts;
  language: Language;
  server: AccountServer;
  account: Account;
  onRemoved: () => void;
  onSignedOut: () => void;
}) {
  const id = useId();
  const format = formats(language);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { credits, email, subscription } = account;
  const dollars = credits.paid - credits.pack;
  const pack = Math.floor(credits.pack / CREDIT);
  const lost = [
    dollars > 0 ? format.balance(dollars) : null,
    pack > 0 ? t.inCredits(pack, format.number(pack)) : null,
  ]
    .filter(Boolean)
    .join(" + ");
  const matches = typed.trim().toLowerCase() === email;

  const submit = async (event: FormEvent) => {
    event.preventDefault();

    if (!matches || busy) {
      return;
    }

    setBusy(true);
    setProblem(null);

    try {
      await server.remove();
      onRemoved();
    } catch (error) {
      if (nameOf(error) === "signed_out") {
        onSignedOut();
      } else {
        setProblem(nameOf(error));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t.remove}>
      {subscription && !subscription.ends ? (
        <p className="max-w-xl leading-7">{t.removePlanFirst}</p>
      ) : (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <p className="max-w-xl leading-7">{t.removeDetail}</p>
          {lost ? (
            <p className="mt-3 max-w-xl font-semibold leading-7">{t.removeLoses(lost)}</p>
          ) : null}
          <label htmlFor={id} className="mt-5 block break-words font-semibold">
            {t.removeConfirm(email)}
          </label>
          <div className="mt-2 flex max-w-xl flex-wrap gap-3">
            <input
              id={id}
              className={field}
              type="email"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
            <button
              type="submit"
              className={`${secondaryButton} ${waiting}`}
              disabled={!matches || busy}
            >
              {t.removeForever}
            </button>
          </div>
        </form>
      )}
      {problem ? <Problem>{errorText(t, problem)}</Problem> : null}
    </Section>
  );
}

function AccountPage({ language, server }: { language: Language; server: AccountServer }) {
  const t = texts[language];
  const [account, setAccount] = useState<Account | null>(null);
  const [offers, setOffers] = useState<Offers | null>(null);
  const [view, setView] = useState<"loading" | "signedOut" | "ready">("loading");
  const [problem, setProblem] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [refreshes, setRefreshes] = useState(0);

  const signedOut = useCallback(() => {
    setAccount(null);
    setRefreshes(0);
    setView("signedOut");
  }, []);

  const load = useCallback(async () => {
    try {
      const [found, sold] = await Promise.all([server.account(), server.offers()]);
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
    }

    void load();
  }, [load, t]);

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
          onSignedIn={async () => {
            setMessage(null);
            await load();
          }}
        />
      ) : null}
      {view === "ready" && account && offers ? (
        <>
          <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-1">
            <p className="min-w-0 break-words">
              {t.signedInAs} <strong className="font-semibold">{account.email}</strong>
            </p>
            <button type="button" className={quietButton} onClick={() => void signOut()}>
              {t.signOut}
            </button>
          </div>
          <Balance t={t} language={language} account={account} />
          <Plans
            t={t}
            language={language}
            server={server}
            account={account}
            offers={offers}
            onSignedOut={signedOut}
          />
          <Spending t={t} language={language} account={account} />
          <Remove
            t={t}
            language={language}
            server={server}
            account={account}
            onSignedOut={signedOut}
            onRemoved={() => {
              setMessage(t.removed);
              signedOut();
            }}
          />
        </>
      ) : null}
    </>
  );
}

export function setUpAccount(place: HTMLElement): void {
  const language = LANGUAGES.find(({ id }) => id === document.documentElement.lang)?.id ?? "en";
  createRoot(place).render(
    <AccountPage language={language} server={accountServer(place.dataset.account ?? "")} />,
  );
}
