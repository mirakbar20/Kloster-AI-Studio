import type { KlosterAccount } from "@kloster/ai-protocol";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useKlosterAccount, useKlosterOffers } from "@/hooks/use-kloster";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { creditBalance, formatDate, formatNumber, formatPrice } from "@/i18n/format";
import { buyFromKloster, openKlosterPortal } from "@/services/kloster";

const WAITING_REFRESH = 5_000;

function PlanState({ account }: { account: KlosterAccount }) {
  const t = useT().kloster;
  const { subscription } = account;

  if (!subscription) {
    return null;
  }

  const name = subscription.plan.charAt(0).toUpperCase() + subscription.plan.slice(1);
  const date = formatDate(Date.parse(subscription.nextPayment ?? ""));

  if (subscription.status !== "active") {
    return <p className="text-warning">{t.planUnpaid(name)}</p>;
  }

  return <p>{subscription.ends ? t.planEnds(name, date) : t.planRenews(name, date)}</p>;
}

/** Plans and the pack of credits. Paying itself happens on a page of Dodo Payments in the browser. */
export function KlosterPlans() {
  const t = useT().kloster;
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paidBefore, setPaidBefore] = useState<number | null>(null);
  const account = useKlosterAccount(true, paidBefore === null ? false : WAITING_REFRESH);
  const offers = useKlosterOffers(open);

  if (!account.data?.payments) {
    return null;
  }

  const { credits, plan, subscription } = account.data;
  const arrived = paidBefore !== null && credits.paid > paidBefore;
  const hasPaid = subscription !== null || plan !== "free" || credits.pack > 0;

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);

    try {
      await work();
    } catch (problem) {
      setError(describeError(problem));
    } finally {
      setBusy(false);
    }
  };

  const buy = (item: string) =>
    void run(async () => {
      setPaidBefore(null);
      await buyFromKloster(item);
      setPaidBefore(credits.paid);
    });

  const rows = offers.data
    ? [
        ...offers.data.plans
          .filter(({ price }) => price > 0)
          .map((offer) => ({
            id: offer.id,
            name: offer.name,
            price: t.monthly(formatPrice(offer.price)),
            detail: t.planGives(
              t.credits(creditBalance(offer.credits), formatNumber(creditBalance(offer.credits))),
            ),
            canBuy: subscription === null,
          })),
        {
          id: "pack",
          name: t.credits(offers.data.pack.credits, formatNumber(offers.data.pack.credits)),
          price: formatPrice(offers.data.pack.price),
          detail: t.packGives,
          canBuy: true,
        },
      ]
    : [];

  return (
    <div className="mt-3 space-y-3 text-[0.8125rem] leading-5 text-ink-muted">
      <PlanState account={account.data} />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((current) => !current)}
        >
          {open ? t.hidePlans : t.showPlans}
        </Button>
        {hasPaid ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void run(openKlosterPortal)}
          >
            {t.managePlan}
          </Button>
        ) : null}
      </div>

      <div id={listId} hidden={!open} className="animate-fade-in">
        {offers.isError ? (
          <p className="text-danger" role="alert">
            {describeError(offers.error)}
          </p>
        ) : null}
        <ul className="divide-y divide-line">
          {rows.map(({ id, name, price, detail, canBuy }) => (
            <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-medium text-foreground">
                  {name} · {price}
                </p>
                <p>{detail}</p>
              </div>
              {canBuy ? (
                <Button
                  size="sm"
                  disabled={busy}
                  aria-label={t.buyName(name)}
                  onClick={() => buy(id)}
                >
                  {t.buy}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {subscription ? <p className="mt-2">{t.changePlan}</p> : null}
        <p className="mt-2">{t.payNote}</p>
      </div>

      {error ? (
        <p className="text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <p role="status" className={arrived ? "text-success" : undefined}>
        {paidBefore === null ? null : arrived ? t.paid : t.payInBrowser}
      </p>
    </div>
  );
}
