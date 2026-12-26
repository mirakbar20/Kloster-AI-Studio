import { useEffect, useRef } from "react";
import { useProviderModels } from "@/hooks/use-ai";
import { creditsFor, useKlosterAccount } from "@/hooks/use-kloster";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { creditBalance, formatNumber, formatRate } from "@/i18n/format";
import { taskCostOf } from "@/lib/reasoning";
import { useUIStore } from "@/stores/ui-store";

/** How fast the chosen model uses the balance and what is left, next to the place to write a task. */
export function KlosterCost({ busy }: { busy: boolean }) {
  const t = useT().kloster;
  const selected = useUIStore((state) => state.selectedModel);
  const shown = selected?.provider === "kloster";
  const catalog = useProviderModels(shown ? "kloster" : null, shown);
  const account = useKlosterAccount(shown, busy ? 15_000 : false);
  const wasBusy = useRef(busy);
  const { refetch } = account;

  useEffect(() => {
    if (wasBusy.current && !busy && shown) {
      void refetch();
    }
    wasBusy.current = busy;
  }, [busy, refetch, shown]);

  if (!shown) {
    return null;
  }

  const model = catalog.data?.models.find(({ id }) => id === selected.model);
  const price = taskCostOf(model, selected.reasoning);
  const left = account.data ? creditsFor(model, account.data) : null;
  const credits = creditBalance(left ?? 0);
  const short = price !== null && left !== null && left < price;

  return (
    <p
      className="mt-1 px-1 text-xs leading-5 text-ink-muted"
      title={price === null ? undefined : t.rateNote}
    >
      {[
        price === null ? null : formatRate(price),
        left === null ? null : t.left(t.credits(credits, formatNumber(credits))),
      ]
        .filter(Boolean)
        .join(" · ")}
      {short ? <span className="text-warning"> {t.mayNotSuffice}</span> : null}
      {account.isError ? (
        <span className="text-danger"> {describeError(account.error)}</span>
      ) : null}
    </p>
  );
}
