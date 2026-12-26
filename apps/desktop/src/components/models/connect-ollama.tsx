import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useConnectProvider } from "@/hooks/use-connect-provider";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";

interface ConnectOllamaProps {
  onConnected: (result: { modelCount: number; keyRemoved: boolean }) => void;
  onCancel?: () => void;
}

/** Ollama needs neither a key nor an address, so there is one button. */
export function ConnectOllama({ onConnected, onCancel }: ConnectOllamaProps) {
  const t = useT();
  const connect = useConnectProvider();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConnect = async () => {
    setBusy(true);
    setError(null);
    const result = await connect({ provider: "ollama", apiKey: "" });
    setBusy(false);

    if (result.ok) {
      onConnected(result);
    } else {
      setError(describeError(result.error));
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-ink-muted">{t.models.ollamaNote}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="decision" size="lg" disabled={busy} onClick={() => void handleConnect()}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {busy ? t.models.connecting : t.models.ollamaConnect}
        </Button>
        {onCancel ? (
          <Button variant="ghost" size="lg" disabled={busy} onClick={onCancel}>
            {t.common.cancel}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p className="text-sm leading-6 text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <div className="space-y-1 text-[0.8125rem] leading-5 text-ink-muted">
        <p>{t.models.ollamaWhere}</p>
        <p className="select-all break-all font-mono text-foreground">ollama.com/download</p>
        <p>{t.models.ollamaSlow}</p>
      </div>
    </div>
  );
}
