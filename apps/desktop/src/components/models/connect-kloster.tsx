import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { KlosterWays } from "@/components/models/kloster-ways";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConnectProvider } from "@/hooks/use-connect-provider";
import { klosterAccountKey, useKlosterWays } from "@/hooks/use-kloster";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { sendKlosterCode, signInToKloster } from "@/services/kloster";
import { useUIStore } from "@/stores/ui-store";

interface ConnectKlosterProps {
  onConnected: (result: { modelCount: number; keyRemoved: boolean }) => void;
  onCancel?: () => void;
}

/** Google or GitHub, or an email and then the code that was sent to it. */
export function ConnectKloster({ onConnected, onCancel }: ConnectKlosterProps) {
  const t = useT();
  const connect = useConnectProvider();
  const queryClient = useQueryClient();
  const language = useUIStore((state) => state.language);
  const fieldId = useId();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inBrowser, setInBrowser] = useState(false);
  const ways = useKlosterWays().data ?? [];
  const [error, setError] = useState<string | null>(null);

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

  /** The token is in the vault already. */
  const finish = async () => {
    queryClient.removeQueries({ queryKey: klosterAccountKey });
    const result = await connect({ provider: "kloster", apiKey: "" });

    if (!result.ok) {
      throw result.error;
    }

    onConnected(result);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (sentTo === null) {
      const address = email.trim();

      if (!address) {
        setError(t.kloster.enterEmail);
        return;
      }

      void run(async () => {
        await sendKlosterCode(address, language);
        setSentTo(address);
      });
      return;
    }

    if (!code.trim()) {
      setError(t.kloster.enterCode);
      return;
    }

    void run(async () => {
      await signInToKloster(sentTo, code.trim());
      await finish();
    });
  };

  const label = sentTo === null ? t.kloster.getCode : t.kloster.signIn;

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {ways.length > 0 && sentTo === null ? (
        <KlosterWays ways={ways} disabled={busy} onSignedIn={finish} onWaiting={setInBrowser} />
      ) : null}
      <p className="text-sm leading-6 text-ink-muted" role="status">
        {sentTo !== null
          ? t.kloster.codeSent(sentTo)
          : ways.length > 0
            ? t.kloster.orByEmail
            : t.kloster.note}
      </p>
      <div>
        <label htmlFor={fieldId} className="text-sm font-medium text-foreground">
          {sentTo === null ? t.kloster.email : t.kloster.code}
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          {sentTo === null ? (
            <Input
              key="email"
              id={fieldId}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              spellCheck={false}
              className="h-11 min-w-0 flex-1 basis-60"
            />
          ) : (
            <Input
              key="code"
              id={fieldId}
              value={code}
              autoFocus
              onChange={(event) => setCode(event.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              className="h-11 min-w-0 flex-1 basis-60"
            />
          )}
          <Button type="submit" variant="primary" size="lg" disabled={busy || inBrowser}>
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {label}
          </Button>
          {sentTo !== null ? (
            <Button
              variant="ghost"
              size="lg"
              disabled={busy}
              onClick={() => {
                setSentTo(null);
                setCode("");
                setError(null);
              }}
            >
              {t.kloster.otherEmail}
            </Button>
          ) : null}
          {onCancel ? (
            <Button variant="ghost" size="lg" disabled={busy} onClick={onCancel}>
              {t.common.cancel}
            </Button>
          ) : null}
        </div>
      </div>
      {error ? (
        <p className="text-sm leading-6 text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <p className="text-[0.8125rem] leading-5 text-ink-muted">{t.kloster.privacy}</p>
    </form>
  );
}
