import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ConnectKloster } from "@/components/models/connect-kloster";
import { KlosterDelete } from "@/components/models/kloster-delete";
import { KlosterPlans } from "@/components/models/kloster-plans";
import { Button } from "@/components/ui/button";
import { aiKeys, useKlosterProvider } from "@/hooks/use-ai";
import { klosterAccountKey, useKlosterAccount, useKlosterProfile } from "@/hooks/use-kloster";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { creditBalance, creditCost, formatDate, formatNumber } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { removeProviderCredentials } from "@/services/ai";
import { useUIStore } from "@/stores/ui-store";

function Person({ email }: { email: string }) {
  const profile = useKlosterProfile(true).data;

  return (
    <div className="flex items-center gap-3">
      {profile?.picture ? (
        <img src={profile.picture} alt="" className="size-10 shrink-0 rounded-full object-cover" />
      ) : null}
      <div className="min-w-0">
        {profile?.name ? (
          <p className="break-words text-sm font-medium text-foreground">{profile.name}</p>
        ) : null}
        <p
          className={cn(
            "break-words",
            profile?.name
              ? "text-[0.8125rem] leading-5 text-ink-muted"
              : "text-sm font-medium text-foreground",
          )}
        >
          {email}
        </p>
      </div>
    </div>
  );
}

function AccountFacts({ accountOnly }: { accountOnly: boolean }) {
  const t = useT().kloster;
  const account = useKlosterAccount(true);

  if (account.isError) {
    return (
      <p className="text-sm leading-6 text-danger" role="alert">
        {describeError(account.error)}
      </p>
    );
  }

  if (!account.data) {
    return null;
  }

  if (accountOnly) {
    return (
      <>
        <Person email={account.data.email} />
        <p className="mt-3 text-[0.8125rem] leading-5 text-ink-muted">{t.accountOnly.noModels}</p>
      </>
    );
  }

  const { credits, email, month, plan, planUntil, subscription } = account.data;
  const pack = creditBalance(credits.pack);
  const balance = [
    [t.paidBalance, formatNumber(creditBalance(credits.paid - credits.pack))],
    [t.freeBalance, formatNumber(creditBalance(credits.free))],
    ...(pack > 0 ? [[t.packBalance, formatNumber(pack)]] : []),
  ];

  return (
    <>
      <Person email={email} />
      {subscription ? null : (
        <p className="mt-2 text-[0.8125rem] leading-5 text-ink-muted">
          {plan === "free"
            ? t.freePlan
            : t.planEnds(
                plan.charAt(0).toUpperCase() + plan.slice(1),
                formatDate(Date.parse(planUntil ?? "")),
              )}
        </p>
      )}
      <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
        {balance.map(([name, value]) => (
          <div key={name}>
            <dt className="text-[0.8125rem] leading-5 text-ink-muted">{name}</dt>
            <dd className="text-xl font-semibold tabular-nums text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <KlosterPlans />
      <h3 className="mt-6 border-t border-line pt-6 text-sm font-semibold leading-6 text-foreground">
        {t.month}
      </h3>
      {month.length === 0 ? (
        <p className="mt-1 text-[0.8125rem] leading-5 text-ink-muted">{t.noSpending}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line text-[0.8125rem] leading-5">
          {month.map(({ model, requests, cost }) => (
            <li key={model} className="flex items-baseline gap-4 py-2">
              <span className="min-w-0 flex-1 break-words text-foreground">{model}</span>
              <span className="shrink-0 text-ink-muted">
                {t.requests(requests, formatNumber(requests))}
              </span>
              <span className="min-w-24 shrink-0 text-right tabular-nums text-foreground">
                {t.credits(creditCost(cost), formatNumber(creditCost(cost)))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The Kloster account: signing in, plan, balance, spending, signing out, and deleting it. */
export function AccountSettings() {
  const t = useT();
  const queryClient = useQueryClient();
  const provider = useKlosterProvider();
  const signedIn = provider?.configured ?? false;
  const accountOnly = provider?.accountOnly ?? false;
  const account = useKlosterAccount(signedIn);
  const selectedModel = useUIStore((state) => state.selectedModel);
  const setSelectedModel = useUIStore((state) => state.setSelectedModel);
  const openSettings = useUIStore((state) => state.openSettings);
  const [asking, setAsking] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const leave = async (text: string) => {
    if (selectedModel?.provider === "kloster") {
      setSelectedModel(null);
    }
    setAsking(false);
    setError(null);
    setMessage(text);
    await queryClient.invalidateQueries({ queryKey: aiKeys.providers });
    queryClient.removeQueries({ queryKey: aiKeys.models("kloster") });
    // The next person on this computer must not see the balance of this one.
    queryClient.removeQueries({ queryKey: klosterAccountKey });
  };

  const handleSignOut = async () => {
    setBusy(true);
    setError(null);

    try {
      await removeProviderCredentials("kloster");
      await leave(t.kloster.signedOut);
    } catch (problem) {
      setError(describeError(problem));
    } finally {
      setBusy(false);
    }
  };

  const status = (
    <>
      {message ? (
        <p className="mb-4 text-[0.8125rem] leading-5 text-success" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mb-4 text-[0.8125rem] leading-5 text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );

  if (!signedIn || signingIn) {
    return (
      <>
        {status}
        <ConnectKloster
          onCancel={signingIn ? () => setSigningIn(false) : undefined}
          onConnected={({ modelCount }) => {
            setSigningIn(false);
            setMessage(accountOnly ? null : t.models.connected(modelCount));
          }}
        />
      </>
    );
  }

  return (
    <>
      {status}
      {selectedModel || accountOnly ? null : (
        <Button size="sm" className="mb-4" onClick={() => openSettings("models")}>
          {t.shell.chooseModel}
        </Button>
      )}
      <AccountFacts accountOnly={accountOnly} />
      <div className="mt-6 border-t border-line pt-4">
        <div className="-ml-3 flex flex-wrap items-center gap-1">
          {account.isError ? (
            <Button variant="ghost" size="sm" onClick={() => setSigningIn(true)}>
              {t.kloster.signInAgain}
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={asking}
            disabled={busy}
            onClick={() => setAsking((current) => !current)}
          >
            {t.kloster.signOut}
          </Button>
        </div>
        {asking ? (
          <div
            role="group"
            aria-label={t.kloster.signOut}
            className="mt-2 flex flex-wrap items-center gap-2"
          >
            <p className="min-w-0 flex-1 basis-60 text-[0.8125rem] leading-5 text-ink-muted">
              {accountOnly ? t.kloster.accountOnly.signOutConfirm : t.kloster.signOutConfirm}
            </p>
            <Button variant="danger" size="sm" disabled={busy} onClick={() => void handleSignOut()}>
              {t.kloster.signOut}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
              {t.common.cancel}
            </Button>
          </div>
        ) : null}
        <KlosterDelete onDeleted={() => void leave(t.kloster.deleted)} />
      </div>
    </>
  );
}
