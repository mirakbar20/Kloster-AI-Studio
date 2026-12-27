import { useCallback, useEffect, useState } from "react";
import { secondaryButton } from "../../components/styles";
import type { RequestRow, Usage as UsageOf } from "../account-server";
import { DaysChart } from "./chart";
import { daysOf, modelsOf, tableFile } from "./days";
import {
  errorText,
  formats,
  nameOf,
  Problem,
  quietButton,
  Section,
  Table,
  useLoaded,
  Waiting,
  waiting,
  type Place,
} from "./parts";

const PERIODS = [7, 30, 90] as const;

function save(name: string, text: string) {
  // The mark at the start tells Excel that the letters are Unicode.
  const address = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 1_000);
}

function Requests({ t, language, server, onSignedOut }: Place) {
  const format = formats(language);
  const [rows, setRows] = useState<RequestRow[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(
    async (before?: string) => {
      setBusy(true);
      setProblem(null);

      try {
        const page = await server.requests(before);
        setRows((known) => (before && known ? [...known, ...page.rows] : page.rows));
        setMore(page.more);
      } catch (error) {
        if (nameOf(error) === "signed_out") {
          onSignedOut();
        } else {
          setProblem(nameOf(error));
        }
      } finally {
        setBusy(false);
      }
    },
    [server, onSignedOut],
  );

  useEffect(() => void load(), [load]);

  return (
    <Section title={t.requestList} detail={t.requestListDetail}>
      {rows === null ? (
        <Waiting t={t} problem={problem} again={() => void load()} />
      ) : rows.length === 0 ? (
        <p className="text-ink-muted">{t.noRequests}</p>
      ) : (
        <>
          <Table
            label={t.requestList}
            head={[t.model, t.tokens, t.cost]}
            rows={rows.map((row) => ({
              key: row.created_at,
              cells: [
                <>
                  <span className="block">{row.model}</span>
                  <span className="text-sm text-ink-muted">{format.time(row.created_at)}</span>
                </>,
                row.input_tokens === null || row.output_tokens === null
                  ? "–"
                  : format.number(row.input_tokens + row.output_tokens),
                row.counting ? t.counting : format.spent(row.cost),
              ],
            }))}
          />
          {problem ? <Problem>{errorText(t, problem)}</Problem> : null}
          {more ? (
            <button
              type="button"
              className={`mt-5 ${secondaryButton} ${waiting}`}
              disabled={busy}
              onClick={() => void load(rows.at(-1)?.created_at)}
            >
              {t.showMore}
            </button>
          ) : null}
        </>
      )}
    </Section>
  );
}

export function UsageView(place: Place) {
  const { t, language, server, onSignedOut } = place;
  const format = formats(language);
  const [period, setPeriod] = useState<UsageOf["days"]>(30);
  const load = useCallback(() => server.usage(period), [server, period]);
  const { data, problem, again } = useLoaded(load, onSignedOut);
  const models = data ? modelsOf(data) : [];

  return (
    <>
      <Section title={t.usage}>
        <div role="group" aria-label={t.period} className="mb-6 flex flex-wrap">
          {PERIODS.map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={days === period}
              className="-ml-px min-h-11 border border-line-strong px-4 transition-colors duration-100 first:ml-0 hover:text-lime aria-pressed:bg-lime aria-pressed:text-background"
              onClick={() => setPeriod(days)}
            >
              {t.days(days)}
            </button>
          ))}
        </div>
        {data && !problem ? (
          <>
            <DaysChart t={t} language={language} days={daysOf(data)} />
            {models.length > 0 ? (
              <div className="mt-8">
                <Table
                  label={t.byModel}
                  head={[t.model, t.requests, t.cost]}
                  rows={models.map(({ model, requests, cost }) => ({
                    key: model,
                    cells: [model, format.number(requests), format.spent(cost)],
                  }))}
                />
                <button
                  type="button"
                  className={`mt-3 ${quietButton}`}
                  onClick={() =>
                    save(
                      `kloster-${data.today}.csv`,
                      tableFile(data, [t.day, t.model, t.requests, t.cost], language === "en"),
                    )
                  }
                >
                  {t.saveTable}
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <Waiting t={t} problem={problem} again={again} />
        )}
      </Section>
      <Requests {...place} />
    </>
  );
}
