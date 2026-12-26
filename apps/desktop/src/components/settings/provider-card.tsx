import type { ProviderInfo } from "@kloster/ai-protocol";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ConnectForm } from "@/components/models/connect-form";
import { KlosterBalance } from "@/components/models/kloster-balance";
import { KlosterDelete } from "@/components/models/kloster-delete";
import { KlosterPlans } from "@/components/models/kloster-plans";
import { ProviderModels } from "@/components/settings/provider-models";
import { Button } from "@/components/ui/button";
import { aiKeys } from "@/hooks/use-ai";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { cn } from "@/lib/utils";
import { removeProviderCredentials } from "@/services/ai";
import { useUIStore } from "@/stores/ui-store";

type OpenPart = "none" | "form" | "models" | "disconnect";

export function ProviderCard({ provider }: { provider: ProviderInfo }) {
  const t = useT();
  const queryClient = useQueryClient();
  const selectedModel = useUIStore((state) => state.selectedModel);
  const setSelectedModel = useUIStore((state) => state.setSelectedModel);
  const [open, setOpen] = useState<OpenPart>("none");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const ownServer = provider.id === "openai-compatible";
  const onThisComputer = provider.id === "ollama";
  const kloster = provider.id === "kloster";
  const changeLabel = kloster ? t.kloster.signInAgain : t.models.changeKey;
  const { name } = t.models.providers[provider.id];

  const toggle = (part: OpenPart) => {
    setOpen((current) => (current === part ? "none" : part));
    setError(null);
    setMessage(null);
  };

  const forgetModel = () => {
    if (selectedModel?.provider === provider.id) {
      setSelectedModel(null);
    }
    setOpen("none");
  };

  const refreshProvider = async () => {
    await queryClient.invalidateQueries({ queryKey: aiKeys.providers });
    await queryClient.invalidateQueries({ queryKey: aiKeys.models(provider.id) });
  };

  const handleDeleted = () => {
    forgetModel();
    setError(null);
    setMessage(t.kloster.deleted);
    void refreshProvider();
  };

  const handleDisconnect = async () => {
    setBusy(true);
    setError(null);

    try {
      await removeProviderCredentials(provider.id);
      forgetModel();
      setMessage(
        onThisComputer
          ? t.models.ollamaDisconnected
          : kloster
            ? t.kloster.signedOut
            : t.models.disconnected,
      );
    } catch (removeError) {
      setError(describeError(removeError));
    } finally {
      setBusy(false);
      await refreshProvider();
    }
  };

  let state = t.models.notConnected;

  if (provider.configured) {
    state = ownServer ? t.models.addressSaved : t.models.keySaved;

    if (onThisComputer) {
      state = t.models.ollamaState;
    } else if (kloster) {
      state = t.kloster.signedIn;
    }
  }

  let disconnectQuestion = t.models.disconnectConfirm(name);

  if (ownServer) {
    disconnectQuestion = t.models.disconnectServerConfirm;
  } else if (onThisComputer) {
    disconnectQuestion = t.models.ollamaDisconnectConfirm;
  } else if (kloster) {
    disconnectQuestion = t.kloster.signOutConfirm;
  }

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-60">
          <h3 className="flex flex-wrap items-baseline gap-x-3 text-sm font-medium text-foreground">
            {name}
            <span
              className={cn(
                "text-[0.8125rem] font-normal",
                provider.configured ? "text-success" : "text-ink-subtle",
              )}
            >
              {state}
            </span>
          </h3>
          <p className="text-[0.8125rem] leading-5 text-ink-muted">
            {t.models.details[provider.id]}
          </p>
          {kloster && provider.configured ? <KlosterBalance /> : null}
          {provider.baseUrl && !kloster ? (
            <p className="mt-1 break-all font-mono text-xs text-ink-muted">{provider.baseUrl}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {provider.configured ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={open === "models"}
                onClick={() => toggle("models")}
              >
                {open === "models" ? t.models.hideModels : t.models.showModels}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={open === "disconnect"}
                aria-label={t.models.disconnectName(name)}
                disabled={busy}
                onClick={() => toggle("disconnect")}
              >
                {t.models.disconnect}
              </Button>
            </>
          ) : null}
          {onThisComputer && provider.configured ? null : (
            <Button
              size="sm"
              aria-expanded={open === "form"}
              aria-label={`${provider.configured ? changeLabel : t.models.connect}: ${name}`}
              onClick={() => toggle("form")}
            >
              {provider.configured ? changeLabel : t.models.connect}
            </Button>
          )}
        </div>
      </div>

      {kloster && provider.configured ? (
        <>
          <KlosterPlans />
          <KlosterDelete onDeleted={handleDeleted} />
        </>
      ) : null}

      {message ? (
        <p className="mt-3 text-[0.8125rem] leading-5 text-success" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 text-[0.8125rem] leading-5 text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {open === "disconnect" ? (
        <div
          role="group"
          aria-label={t.models.disconnectName(name)}
          className="mt-3 flex flex-wrap items-center gap-2"
        >
          <p className="min-w-0 flex-1 basis-60 text-[0.8125rem] leading-5 text-ink-muted">
            {disconnectQuestion}
          </p>
          <Button
            variant="danger"
            size="sm"
            disabled={busy}
            onClick={() => void handleDisconnect()}
          >
            {t.models.disconnect}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => toggle("disconnect")}>
            {t.common.cancel}
          </Button>
        </div>
      ) : null}

      {open === "form" ? (
        <div className="mt-4">
          <ConnectForm
            provider={provider}
            onCancel={() => toggle("form")}
            onConnected={({ modelCount, keyRemoved }) => {
              setOpen("models");
              setMessage(
                [t.models.connected(modelCount), keyRemoved ? t.models.keyRemoved : null]
                  .filter(Boolean)
                  .join(" "),
              );
            }}
          />
        </div>
      ) : null}

      {open === "models" && provider.configured ? (
        <div className="mt-4">
          <ProviderModels provider={provider} />
        </div>
      ) : null}
    </li>
  );
}
