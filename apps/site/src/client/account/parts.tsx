import { useCallback, useEffect, useState, type ReactNode } from "react";
import { secondaryButton } from "../../components/styles";
import { LANGUAGES, type Language } from "../../languages";
import type { account as texts } from "../../text/account";
import { Refused, type AccountServer } from "../account-server";

/** What one credit is worth in micro-dollars. */
export const CREDIT = 1_000;

export type Texts = (typeof texts)[Language];

/** What every section of the page needs. */
export interface Place {
  t: Texts;
  language: Language;
  server: AccountServer;
  onSignedOut: () => void;
}

export const field =
  "min-h-11 w-full min-w-0 flex-1 basis-60 border border-line-strong bg-surface px-4 text-base text-foreground";
export const quietButton =
  "inline-flex min-h-11 items-center px-3 -mx-3 text-foreground underline decoration-ink-subtle underline-offset-4 transition-colors hover:decoration-foreground disabled:opacity-60";
export const waiting = "disabled:cursor-default disabled:opacity-60";

export function formats(language: Language) {
  const { locale } = LANGUAGES.find(({ id }) => id === language)!;
  const day = (value: string | null, options: Intl.DateTimeFormatOptions) =>
    value ? new Date(value).toLocaleDateString(locale, options) : "";
  return {
    number: (value: number) => value.toLocaleString(locale),
    /** Without the Russian "г." at the end, because a full stop often follows. */
    date: (value: string | null) =>
      day(value, { day: "numeric", month: "long", year: "numeric" }).replace(/\sг\.$/, ""),
    /** A day of the calendar, such as 2026-12-28. It is the same day in every time zone. */
    day: (value: string) => day(value, { day: "numeric", month: "long", timeZone: "UTC" }),
    time: (value: string) =>
      new Date(value).toLocaleString(locale, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
    price: (micros: number) =>
      (micros / 1_000_000).toLocaleString(locale, {
        style: "currency",
        currency: "USD",
        currencyDisplay: "narrowSymbol",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    /** A sum that was paid, in the smallest unit of its currency. */
    paid: (amount: number, currency: string) => {
      const style = { style: "currency", currency, currencyDisplay: "narrowSymbol" } as const;
      const format = new Intl.NumberFormat(locale, style);
      return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
    },
    /** Rounded down, so that it never promises too much. */
    credits: (micros: number) => Math.floor(micros / CREDIT).toLocaleString(locale),
    /** Rounded up, so that it never promises too little. */
    spent: (micros: number) => Math.ceil(micros / CREDIT).toLocaleString(locale),
  };
}

export const planName = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);
export const nameOf = (problem: unknown) =>
  problem instanceof Refused ? problem.message : "other";
export const errorText = (t: Texts, name: string) =>
  name in t.errors ? t.errors[name as keyof Texts["errors"]] : t.errors.other;

export function Section({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-line-strong py-9 first:border-t-0 first:pt-0">
      <h2 className="text-balance break-words font-display text-entry uppercase">{title}</h2>
      {detail ? <p className="mt-3 max-w-2xl leading-7 text-ink-muted">{detail}</p> : null}
      <div className="mt-6 min-w-0">{children}</div>
    </section>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-4 text-danger">
      {children}
    </p>
  );
}

/** Asks the server for one part of the page, and again when `load` changes. */
export function useLoaded<T>(load: () => Promise<T>, onSignedOut: () => void) {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let current = true;
    load().then(
      (found) => {
        if (current) {
          setData(found);
          setProblem(null);
        }
      },
      (error: unknown) => {
        if (!current) {
          return;
        }
        if (nameOf(error) === "signed_out") {
          onSignedOut();
        } else {
          setProblem(nameOf(error));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [load, onSignedOut, round]);

  const again = useCallback(() => {
    setProblem(null);
    setRound((count) => count + 1);
  }, []);
  return { data, problem, again };
}

/** The state of a part that is not there yet. */
export function Waiting({
  t,
  problem,
  again,
}: {
  t: Texts;
  problem: string | null;
  again: () => void;
}) {
  return problem ? (
    <>
      <Problem>{errorText(t, problem)}</Problem>
      <button type="button" className={`mt-4 ${secondaryButton}`} onClick={again}>
        {t.tryAgain}
      </button>
    </>
  ) : (
    <p className="text-ink-muted">{t.loadingPart}</p>
  );
}

const cell = (index: number, words: number) =>
  `py-3 align-top ${index < words ? "pr-4 [overflow-wrap:anywhere]" : "pl-3 text-right tabular-nums"}`;

/** A plain table. The first columns are words, the others are numbers on the right. */
export function Table({
  label,
  head,
  rows,
  words = 1,
}: {
  label: string;
  head: string[];
  rows: { key: string; cells: ReactNode[] }[];
  words?: number;
}) {
  return (
    <table aria-label={label} className="w-full border-collapse text-left text-[0.9375rem]">
      <thead>
        <tr className="border-b border-line-strong text-ink-muted">
          {head.map((name, index) => (
            <th key={name} scope="col" className={`${cell(index, words)} font-normal`}>
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ key, cells }) => (
          <tr key={key} className="border-b border-line">
            {cells.map((content, index) => (
              <td key={head[index]} className={cell(index, words)}>
                {content}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
