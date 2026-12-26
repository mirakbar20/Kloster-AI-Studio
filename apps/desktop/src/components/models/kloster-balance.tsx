import { useEffect, useRef } from "react";
import { useProviderModels } from "@/hooks/use-ai";
import { creditsFor, useKlosterAccount } from "@/hooks/use-kloster";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import {
  creditBalance,
  creditPrice,
  formatBalance,
  formatNumber,
  formatPrice,
} from "@/i18n/format";
import { useUIStore } from "@/stores/ui-store";

/** Who is signed in and what is left, in settings. */
export function KlosterBalance() {
  const t = useT().kloster;
  const account = useKlosterAccount(true);

  if (account.isError) {
    return (
      <p className="mt-1 text-[0.8125rem] leading-5 text-danger" role="alert">
        {describeError(account.error)}
      </p>
    );
  }

  if (!account.data) {
    return null;
  }

  const { credits, email } = account.data;
  const pack = creditBalance(credits.pack);

  return (
    <p className="mt-1 break-words text-[0.8125rem] leading-5 text-foreground">
      {[
        email,
        t.paidLeft(formatBalance(credits.paid - credits.pack)),
        t.freeLeft(formatBalance(credits.free)),
        pack > 0 ? t.credits(pack, formatNumber(pack)) : null,
      ]
        .filter(Boolean)
        .join(" · ")}
    </p>
  );
}

/** What a usual task costs with the chosen model and what is left, next to the place to write it. */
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
  const price = model?.taskCost ?? null;
  const left = account.data ? creditsFor(model, account.data) : null;
  const inPack = account.data?.credits.pack ?? 0;
  const inDollars = (left ?? 0) - inPack;
  const inCredits = (count: number) => t.credits(count, formatNumber(count));
  // Somebody who has only credits left sees one unit, not two.
  const priceText =
    price === null
      ? null
      : inPack > 0 && inDollars <= 0
        ? inCredits(creditPrice(price))
        : formatPrice(price);
  const leftText = [
    inPack === 0 || inDollars > 0 ? formatBalance(inDollars) : null,
    inPack > 0 ? inCredits(creditBalance(inPack)) : null,
  ]
    .filter(Boolean)
    .join(" + ");
  const short = price !== null && left !== null && left < price;

  return (
    <p
      className="mt-1 px-1 text-xs leading-5 text-ink-muted"
      title={price === null ? undefined : t.priceNote}
    >
      {[priceText === null ? null : t.taskPrice(priceText), left === null ? null : t.left(leftText)]
        .filter(Boolean)
        .join(" · ")}
      {short ? <span className="text-warning"> {t.mayNotSuffice}</span> : null}
      {account.isError ? (
        <span className="text-danger"> {describeError(account.error)}</span>
      ) : null}
    </p>
  );
}
