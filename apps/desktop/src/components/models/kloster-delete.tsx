import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKlosterProvider } from "@/hooks/use-ai";
import { useKlosterAccount } from "@/hooks/use-kloster";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { creditBalance, formatNumber } from "@/i18n/format";
import { deleteKlosterAccount } from "@/services/kloster";

/** Deletes the account on the server. The person types the email, because it cannot be undone. */
export function KlosterDelete({ onDeleted }: { onDeleted: () => void }) {
  const t = useT();
  const panelId = useId();
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const account = useKlosterAccount(true);
  const accountOnly = useKlosterProvider()?.accountOnly;

  if (!account.data) {
    return null;
  }

  const { credits, email, subscription } = account.data;
  const paying = subscription !== null && !subscription.ends;
  const left = creditBalance(credits.paid);
  const matches = typed.trim().toLowerCase() === email;

  const toggle = () => {
    setOpen((current) => !current);
    setTyped("");
    setError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!matches || busy) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await deleteKlosterAccount();
      onDeleted();
    } catch (problem) {
      setError(describeError(problem));
      // The plan may have been paid or ended in the browser meanwhile.
      void account.refetch();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2 text-[0.8125rem] leading-5 text-ink-muted">
      <Button
        variant="ghost"
        size="sm"
        className="-ml-3"
        aria-expanded={open}
        aria-controls={panelId}
        disabled={busy}
        onClick={toggle}
      >
        {t.kloster.deleteAccount}
      </Button>
      <div id={panelId} hidden={!open} className="mt-2 animate-fade-in space-y-3">
        {paying ? (
          <p>{t.kloster.deletePlanFirst}</p>
        ) : (
          <>
            <p>{accountOnly ? t.kloster.accountOnly.deleteDetail : t.kloster.deleteDetail}</p>
            {left > 0 ? (
              <p className="text-warning">
                {t.kloster.deleteLoses(t.kloster.credits(left, formatNumber(left)))}
              </p>
            ) : null}
            <form onSubmit={(event) => void handleSubmit(event)} noValidate>
              <label htmlFor={fieldId} className="break-words font-medium text-foreground">
                {t.kloster.deleteConfirm(email)}
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Input
                  id={fieldId}
                  type="email"
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  className="min-w-0 flex-1 basis-60"
                />
                <Button type="submit" variant="danger" size="sm" disabled={!matches || busy}>
                  {t.kloster.deleteForever}
                </Button>
                <Button variant="ghost" size="sm" disabled={busy} onClick={toggle}>
                  {t.common.cancel}
                </Button>
              </div>
            </form>
          </>
        )}
        {error ? (
          <p className="text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
