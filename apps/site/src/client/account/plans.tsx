import { useState } from "react";
import { secondaryButton } from "../../components/styles";
import type { Language } from "../../languages";
import type { Account, AccountServer, Offers } from "../account-server";
import {
  errorText,
  formats,
  nameOf,
  planName,
  Problem,
  quietButton,
  Section,
  waiting,
  type Texts,
} from "./parts";

/** What plan the person has now, in one sentence. */
export function planState(t: Texts, language: Language, account: Account): string {
  const format = formats(language);
  const { subscription, plan } = account;

  if (subscription && subscription.status !== "active") {
    return t.planUnpaid(planName(subscription.plan));
  }

  if (subscription) {
    const say = subscription.ends ? t.planEnds : t.planRenews;
    return say(planName(subscription.plan), format.date(subscription.next_payment));
  }

  return plan === "free" ? t.freePlan : t.planEnds(planName(plan), format.date(account.plan_until));
}

export function Plans({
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

  const rows = [
    ...offers.plans
      .filter(({ price }) => price > 0)
      .map((offer) => ({
        id: offer.id,
        name: offer.name,
        price: t.monthly(format.price(offer.price)),
        detail: t.planGives(format.credits(offer.credits)),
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
      <p className="text-lg font-semibold">{planState(t, language, account)}</p>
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
