import { useCallback } from "react";
import { textLink } from "../../components/styles";
import type { Account } from "../account-server";
import { DaysChart } from "./chart";
import { daysOf } from "./days";
import { nextMonth } from "./limit";
import { formats, Section, useLoaded, Waiting, type Place } from "./parts";
import { planState } from "./plans";

export function Overview({
  t,
  language,
  server,
  onSignedOut,
  account,
}: Place & { account: Account }) {
  const format = formats(language);
  const { free, paid, pack } = account.credits;
  const { month, spent } = account.limit;
  const load = useCallback(() => server.usage(7), [server]);
  const usage = useLoaded(load, onSignedOut);
  const parts = [
    [t.paidBalance, format.credits(paid - pack)],
    [t.freeBalance, format.credits(free)],
    ...(pack > 0 ? [[t.credits, format.credits(pack)]] : []),
  ];

  return (
    <>
      <Section title={t.balance} detail={t.balanceDetail}>
        <dl className="flex flex-wrap gap-x-12 gap-y-5">
          {parts.map(([name, value]) => (
            <div key={name}>
              <dt className="text-ink-muted">{name}</dt>
              <dd className="mt-1 font-display text-section tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 leading-7">
          {planState(t, language, account)}{" "}
          <a className={textLink} href="#credits">
            {t.plans}
          </a>
        </p>
        {month === null ? null : (
          <p className="mt-2 leading-7">
            {spent >= month
              ? t.limitReached(format.credits(month), format.day(nextMonth(new Date())))
              : t.limitState(format.spent(spent), format.credits(month))}{" "}
            <a className={textLink} href="#settings">
              {t.changeLimit}
            </a>
          </p>
        )}
      </Section>
      <Section title={t.week}>
        {usage.data ? (
          <DaysChart t={t} language={language} days={daysOf(usage.data)} />
        ) : (
          <Waiting t={t} problem={usage.problem} again={usage.again} />
        )}
        <p className="mt-4">
          <a className={textLink} href="#usage">
            {t.allUse}
          </a>
        </p>
      </Section>
    </>
  );
}
