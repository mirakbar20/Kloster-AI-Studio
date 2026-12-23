import type { ProviderInfo } from "@kloster/ai-protocol";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ConnectForm } from "@/components/models/connect-form";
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
  const { name } = t.models.providers[provider.id];

  const toggle = (part: OpenPart) => {
    setOpen((current) => (current === part ? "none" : part));
    setError(null);
    setMessage(null);
  };

  const handleDisconnect = async () => {
    setBusy(true);
    setError(null);

    try {
      await removeProviderCredentials(provider.id);

      if (selectedModel?.provider === provider.id) {
        setSelectedModel(null);
      }

      setOpen("none");
      setMessage(t.models.disconnected);
    } catch (removeError) {
      setError(describeError(removeError));
    } finally {
      setBusy(false);
      await queryClient.invalidateQueries({ queryKey: aiKeys.providers });
      await queryClient.invalidateQueries({ queryKey: aiKeys.models(provider.id) });
    }
  };

  let state = t.models.notConnected;

  if (provider.configured) {
    state = ownServer ? t.models.addressSaved : t.models.keySaved;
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
          {provider.baseUrl ? (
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
          <Button
            size="sm"
            aria-expanded={open === "form"}
            aria-label={`${provider.configured ? t.models.changeKey : t.models.connect}: ${name}`}
            onClick={() => toggle("form")}
          >
            {provider.configured ? t.models.changeKey : t.models.connect}
          </Button>
        </div>
      </div>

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
            {ownServer ? t.models.disconnectServerConfirm : t.models.disconnectConfirm(name)}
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
