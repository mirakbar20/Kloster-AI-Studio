import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { startKlosterSignIn, type KlosterSignIn, type Way } from "@/services/kloster";
import { errorCode } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

/** The marks of both companies as their own rules want them: not recoloured, and on white. */
const MARKS: Record<Way, ReactNode> = {
  google: (
    <svg viewBox="0 0 48 48" className="size-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  ),
  github: (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0" fill="#000000" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  ),
};

interface KlosterWaysProps {
  ways: Way[];
  disabled: boolean;
  /** Runs when the token is in the OS vault. What it throws is shown here. */
  onSignedIn: () => Promise<void>;
  onWaiting: (waiting: boolean) => void;
}

/** Signs in with Google or GitHub in the browser. The token goes to the OS vault, never here. */
export function KlosterWays({ ways, disabled, onSignedIn, onWaiting }: KlosterWaysProps) {
  const t = useT();
  const language = useUIStore((state) => state.language);
  const current = useRef<KlosterSignIn | null>(null);
  const [waitingFor, setWaitingFor] = useState<Way | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      void current.current?.cancel().catch(() => undefined);
    },
    [],
  );

  const handleSignIn = async (way: Way) => {
    setWaitingFor(way);
    onWaiting(true);
    setError(null);
    const signIn = startKlosterSignIn(way, language);
    current.current = signIn;

    try {
      await signIn.done;
      current.current = null;
      await onSignedIn();
    } catch (problem) {
      current.current = null;
      if (errorCode(problem) !== "sign_in_cancelled") {
        setError(describeError(problem));
      }
    } finally {
      setWaitingFor(null);
      onWaiting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {ways.map((way) => (
          <Button
            key={way}
            size="lg"
            className="min-w-0 flex-1 basis-56 border-[#747775] bg-white text-[#1f1f1f] hover:bg-[#ececec] hover:text-[#1f1f1f]"
            disabled={disabled || waitingFor !== null}
            onClick={() => void handleSignIn(way)}
          >
            {waitingFor === way ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              MARKS[way]
            )}
            {t.kloster.continueWith(way === "google" ? "Google" : "GitHub")}
          </Button>
        ))}
        {waitingFor ? (
          <Button
            variant="ghost"
            size="lg"
            onClick={() => void current.current?.cancel().catch(() => undefined)}
          >
            {t.common.cancel}
          </Button>
        ) : null}
      </div>
      <p className="text-[0.8125rem] leading-5 text-ink-muted empty:hidden" role="status">
        {waitingFor ? t.models.signInWaiting : null}
      </p>
      {error ? (
        <p className="text-sm leading-6 text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
