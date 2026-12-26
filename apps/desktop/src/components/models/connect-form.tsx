import type { ProviderInfo } from "@kloster/ai-protocol";
import { Loader2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { ConnectKloster } from "@/components/models/connect-kloster";
import { ConnectOllama } from "@/components/models/connect-ollama";
import { OpenrouterSignInButton } from "@/components/models/openrouter-sign-in";
import { LM_STUDIO, serviceAt, SERVICES } from "@/components/models/services";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useConnectProvider } from "@/hooks/use-connect-provider";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";

const KEY_PAGES: Partial<Record<ProviderInfo["id"], string>> = {
  anthropic: "platform.claude.com/settings/keys",
  google: "aistudio.google.com/apikey",
  openai: "platform.openai.com/api-keys",
  openrouter: "openrouter.ai/settings/keys",
};

interface ConnectFormProps {
  provider: ProviderInfo;
  onConnected: (result: { modelCount: number; keyRemoved: boolean }) => void;
  onCancel?: () => void;
}

export function ConnectForm(props: ConnectFormProps) {
  if (props.provider.id === "kloster") {
    return <ConnectKloster onConnected={props.onConnected} onCancel={props.onCancel} />;
  }

  return props.provider.id === "ollama" ? (
    <ConnectOllama onConnected={props.onConnected} onCancel={props.onCancel} />
  ) : (
    <KeyForm {...props} />
  );
}

function KeyForm({ provider, onConnected, onCancel }: ConnectFormProps) {
  const t = useT();
  const connect = useConnectProvider();
  const fieldId = useId();
  const ownServer = provider.id === "openai-compatible";
  const { maker, name } = t.models.providers[provider.id];
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl ?? "");
  const service = ownServer ? serviceAt(baseUrl) : null;
  const keyOwner = service?.name ?? (ownServer || provider.id === "openrouter" ? name : maker);
  const keyPage = service?.page ?? KEY_PAGES[provider.id];
  const signsIn = provider.id === "openrouter";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const key = apiKey.trim();
    const address = baseUrl.trim();

    if (ownServer && !address) {
      setError(t.models.enterAddress);
      return;
    }

    if (!ownServer && !provider.configured && !key) {
      setError(t.models.enterKey);
      return;
    }

    setBusy(true);
    setError(null);

    const result = await connect({
      provider: provider.id,
      baseUrl: ownServer ? address : undefined,
      apiKey: key,
    }).finally(() => {
      setApiKey("");
      setBusy(false);
    });

    if (result.ok) {
      onConnected(result);
      return;
    }

    setError(
      [result.keyRemoved ? t.models.keyRemoved : null, describeError(result.error)]
        .filter(Boolean)
        .join(" "),
    );
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
      {signsIn ? (
        <>
          <OpenrouterSignInButton disabled={busy} onConnected={onConnected} />
          <p className="border-t border-line pt-4 text-sm text-ink-muted">{t.models.orPasteKey}</p>
        </>
      ) : null}

      {ownServer ? (
        <div>
          <label htmlFor={`${fieldId}-service`} className="text-sm font-medium text-foreground">
            {t.models.service}
          </label>
          <Select
            id={`${fieldId}-service`}
            value={service?.address ?? ""}
            onChange={(event) => setBaseUrl(event.target.value)}
            className="mt-2 h-11 w-full border-line-strong"
          >
            <option value="">{t.models.ownAddress}</option>
            {[...SERVICES, LM_STUDIO].map(({ name, address }) => (
              <option key={address} value={address}>
                {name}
              </option>
            ))}
          </Select>
        </div>
      ) : null}

      {ownServer ? (
        <div>
          <label htmlFor={`${fieldId}-address`} className="text-sm font-medium text-foreground">
            {t.models.address}
          </label>
          <Input
            id={`${fieldId}-address`}
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="http://localhost:8000/v1"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            className="mt-2 h-11 font-mono text-[0.8125rem]"
          />
        </div>
      ) : null}

      <div>
        <label htmlFor={`${fieldId}-key`} className="text-sm font-medium text-foreground">
          {t.models.key(keyOwner)}
          {ownServer && (!service || service === LM_STUDIO) ? (
            <span className="font-normal text-ink-subtle"> ({t.common.optional})</span>
          ) : null}
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <Input
            id={`${fieldId}-key`}
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={provider.configured ? t.models.newKeyPlaceholder : t.models.keyPlaceholder}
            aria-describedby={`${fieldId}-note`}
            autoComplete="off"
            spellCheck={false}
            className="h-11 min-w-0 flex-1 basis-60"
          />
          <Button
            type="submit"
            variant={signsIn ? "outline" : "decision"}
            size="lg"
            disabled={busy}
          >
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {busy ? t.models.connecting : t.models.connect}
          </Button>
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

      <div className="text-[0.8125rem] leading-5 text-ink-muted">
        <p id={`${fieldId}-note`}>
          {ownServer ? t.models.serverKeyNote : t.models.keyNote(keyOwner)}
          {provider.configured ? ` ${t.models.savedKeyNote}` : ""}
        </p>
        <details className="mt-2">
          <summary className="w-fit cursor-pointer rounded-sm text-foreground underline decoration-line-strong underline-offset-4 hover:decoration-foreground">
            {t.models.whereKey}
          </summary>
          {keyPage && service !== LM_STUDIO ? (
            <div className="mt-2 space-y-1">
              <p>{t.models.keyPage}</p>
              <p className="select-all break-all font-mono text-foreground">{keyPage}</p>
              <p>{t.models.keyPayment}</p>
            </div>
          ) : (
            <p className="mt-2">{t.models.whereServerKey}</p>
          )}
        </details>
      </div>
    </form>
  );
}
