import { useCallback, useState } from "react";
import { secondaryButton } from "../../components/styles";
import type { Account, Offers } from "../account-server";
import {
  errorText,
  formats,
  nameOf,
  planName,
  Problem,
  Section,
  Table,
  useLoaded,
  Waiting,
  waiting,
  type Place,
} from "./parts";
import { Plans } from "./plans";

export function CreditsView({
  account,
  offers,
  ...place
}: Place & { account: Account; offers: Offers }) {
  const { t, language, server, onSignedOut } = place;
  const format = formats(language);
  const load = useCallback(() => server.money(), [server]);
  const { data, problem, again } = useLoaded(load, onSignedOut);

  return (
    <>
      <Plans {...place} account={account} offers={offers} />
      <Section title={t.creditList} detail={t.creditListDetail}>
        {!data ? (
          <Waiting t={t} problem={problem} again={again} />
        ) : data.credits.length === 0 ? (
          <p className="text-ink-muted">{t.noCredits}</p>
        ) : (
          <Table
            label={t.creditList}
            head={[t.whatFor, t.given, t.left]}
            rows={data.credits.map((row, index) => ({
              key: `${row.created_at}-${index}`,
              cells: [
                <>
                  <span className="block">
                    {row.kind === "plan" && row.plan
                      ? t.fromPlan(planName(row.plan))
                      : row.kind === "pack"
                        ? t.fromPack
                        : row.kind === "gift"
                          ? t.fromGift
                          : t.fromUs}
                  </span>
                  <span className="text-sm text-ink-muted">
                    {format.date(row.created_at)}
                    {". "}
                    {row.expires_at === null
                      ? t.noEnd
                      : row.ended
                        ? t.endedOn(format.date(row.expires_at))
                        : t.worksUntil(format.date(row.expires_at))}
                  </span>
                </>,
                format.credits(row.amount),
                row.ended ? "0" : format.credits(row.left),
              ],
            }))}
          />
        )}
      </Section>
    </>
  );
}

export function PaymentsView({ t, language, server, onSignedOut }: Place) {
  const format = formats(language);
  const load = useCallback(() => server.money(), [server]);
  const { data, problem, again } = useLoaded(load, onSignedOut);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  const openReceipts = async () => {
    setBusy(true);
    setRefused(null);

    try {
      location.assign(await server.portal(language));
    } catch (error) {
      if (nameOf(error) === "signed_out") {
        onSignedOut();
      } else {
        setRefused(nameOf(error));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t.payments} detail={t.paymentsDetail}>
      {!data ? (
        <Waiting t={t} problem={problem} again={again} />
      ) : data.payments.length === 0 ? (
        <p className="text-ink-muted">{t.errors.nothing_paid}</p>
      ) : (
        <>
          <Table
            label={t.payments}
            words={2}
            head={[t.whatFor, t.state, t.sum]}
            rows={data.payments.map((row, index) => ({
              key: `${row.created_at}-${index}`,
              cells: [
                <>
                  <span className="block">
                    {row.item === "pack" ? t.fromPack : t.fromPlan(planName(row.item))}
                  </span>
                  <span className="text-sm text-ink-muted">{format.date(row.created_at)}</span>
                </>,
                t.paymentStates[row.status],
                format.paid(row.amount, row.currency),
              ],
            }))}
          />
          <button
            type="button"
            className={`mt-6 ${secondaryButton} ${waiting}`}
            disabled={busy}
            onClick={() => void openReceipts()}
          >
            {t.receipts}
          </button>
          {refused ? <Problem>{errorText(t, refused)}</Problem> : null}
        </>
      )}
    </Section>
  );
}
