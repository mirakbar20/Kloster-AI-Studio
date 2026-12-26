import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConnectProvider } from "@/hooks/use-connect-provider";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { startOpenrouterSignIn, type OpenrouterSignIn } from "@/services/ai";
import { errorCode } from "@/services/tauri";

interface OpenrouterSignInButtonProps {
  disabled: boolean;
  onConnected: (result: { modelCount: number; keyRemoved: boolean }) => void;
}

/** Signs in in the browser. The key goes from the host to the OS vault and never comes here. */
export function OpenrouterSignInButton({ disabled, onConnected }: OpenrouterSignInButtonProps) {
  const t = useT();
  const connect = useConnectProvider();
  const current = useRef<OpenrouterSignIn | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      void current.current?.cancel().catch(() => undefined);
    },
    [],
  );

  const handleSignIn = async () => {
    setWaiting(true);
    setError(null);
    const signIn = startOpenrouterSignIn();
    current.current = signIn;

    try {
      await signIn.done;
      current.current = null;
      const result = await connect({ provider: "openrouter", apiKey: "" });

      if (result.ok) {
        onConnected(result);
      } else {
        setError(describeError(result.error));
      }
    } catch (signInError) {
      current.current = null;
      if (errorCode(signInError) !== "sign_in_cancelled") {
        setError(describeError(signInError));
      }
    } finally {
      setWaiting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="decision"
          size="lg"
          disabled={disabled || waiting}
          onClick={() => void handleSignIn()}
        >
          {waiting ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {t.models.signIn}
        </Button>
        {waiting ? (
          <Button
            variant="ghost"
            size="lg"
            onClick={() => void current.current?.cancel().catch(() => undefined)}
          >
            {t.common.cancel}
          </Button>
        ) : null}
      </div>
      <p className="text-[0.8125rem] leading-5 text-ink-muted" role="status">
        {waiting ? t.models.signInWaiting : t.models.signInNote}
      </p>
      {error ? (
        <p className="text-sm leading-6 text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
