import { useQueryClient } from "@tanstack/react-query";
import type { ProviderInfo } from "@kloster/ai-protocol";
import { AlertCircle, Loader2, Play, RefreshCw, ShieldCheck, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { aiKeys, useAiProviders, useProviderModels } from "@/hooks/use-ai";
import { cn, formatRelativeTime } from "@/lib/utils";
import {
  listProviderModels,
  removeProviderCredentials,
  saveProviderBaseUrl,
  saveProviderKey,
  startCompletionStream,
  testProvider,
} from "@/services/ai";
import { toErrorMessage, isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

const KEY_REMOVED_NOTICE =
  "The stored API key was removed because it belonged to the previous server. Enter the key for this one if it needs one.";

export function ProviderSettings() {
  const desktop = isDesktopRuntime();
  const providers = useAiProviders();

  if (!desktop) {
    return (
      <p className="text-xs leading-5 text-ink-muted">
        Provider keys are stored by the native desktop app in the OS credential vault. Run{" "}
        <span className="font-mono text-ink-muted">pnpm tauri dev</span> to connect a provider.
      </p>
    );
  }

  if (providers.isPending) {
    return (
      <p className="flex items-center gap-2 text-xs text-ink-muted">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        Reading provider status from the OS credential vault…
      </p>
    );
  }

  if (providers.isError) {
    return (
      <p className="text-xs text-danger" role="alert">
        {toErrorMessage(providers.error)}
      </p>
    );
  }

  return (
    <div className="space-y-2.5">
      {providers.data?.map((provider) => (
        <ProviderCard key={provider.id} provider={provider} />
      ))}
    </div>
  );
}

function ProviderCard({ provider }: { provider: ProviderInfo }) {
  const queryClient = useQueryClient();
  const selectedModel = useUIStore((state) => state.selectedModel);
  const setSelectedModel = useUIStore((state) => state.setSelectedModel);
  const [editing, setEditing] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [testModel, setTestModel] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamOutput, setStreamOutput] = useState("");
  const [streamError, setStreamError] = useState<string | null>(null);
  const cancelRef = useRef<(() => Promise<boolean>) | null>(null);
  const models = useProviderModels(provider.id, expanded && provider.configured);
  const compatible = provider.id === "openai-compatible";
  const canSubmit =
    !busy &&
    (compatible ? baseUrl.trim().length > 0 : provider.configured || apiKey.trim().length > 0);

  useEffect(() => {
    setBaseUrl(provider.baseUrl ?? "");
  }, [provider.baseUrl]);

  useEffect(() => {
    if (!models.data || models.data.models.length === 0) {
      setTestModel("");
      return;
    }

    if (models.data.models.some((model) => model.id === testModel)) {
      return;
    }

    const preferred =
      selectedModel?.provider === provider.id &&
      models.data.models.some((model) => model.id === selectedModel.model)
        ? selectedModel.model
        : models.data.models[0].id;

    setTestModel(preferred);
  }, [models.data, provider.id, selectedModel, testModel]);

  useEffect(() => {
    return () => {
      void cancelRef.current?.();
    };
  }, []);

  const invalidateProvider = async () => {
    await queryClient.invalidateQueries({ queryKey: aiKeys.providers });
    await queryClient.invalidateQueries({ queryKey: aiKeys.models(provider.id) });
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const trimmedKey = apiKey.trim();

    if (compatible && !baseUrl.trim()) {
      setError("Enter the base URL for this OpenAI-compatible endpoint.");
      return;
    }

    if (!compatible && !provider.configured && !trimmedKey) {
      setError("Enter an API key.");
      return;
    }

    setBusy(true);
    let keyRemoved = false;

    try {
      if (compatible) {
        keyRemoved = (await saveProviderBaseUrl(provider.id, baseUrl.trim())).keyRemoved;
      }

      if (trimmedKey) {
        await saveProviderKey(provider.id, trimmedKey);
      }

      const result = await testProvider(provider.id);
      setMessage(
        keyRemoved && !trimmedKey ? `${result.message} ${KEY_REMOVED_NOTICE}` : result.message,
      );
      setEditing(false);
      setExpanded(true);
    } catch (saveError) {
      setError(
        keyRemoved && !trimmedKey
          ? `${KEY_REMOVED_NOTICE} ${toErrorMessage(saveError)}`
          : toErrorMessage(saveError),
      );
    } finally {
      setBusy(false);
      setApiKey("");
      await invalidateProvider();
    }
  };

  const handleRefreshModels = async () => {
    setRefreshing(true);
    setError(null);

    try {
      await listProviderModels(provider.id, true);
      await queryClient.invalidateQueries({ queryKey: aiKeys.models(provider.id) });
    } catch (refreshError) {
      setError(toErrorMessage(refreshError));
    } finally {
      setRefreshing(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      await removeProviderCredentials(provider.id);

      if (selectedModel?.provider === provider.id) {
        setSelectedModel(null);
      }

      setConfirmRemove(false);
      setExpanded(false);
      setEditing(false);
      setStreamOutput("");
      setStreamError(null);
      setMessage("Credentials removed from the OS credential vault.");
    } catch (removeError) {
      setError(toErrorMessage(removeError));
    } finally {
      setBusy(false);
      await invalidateProvider();
    }
  };

  const handleStartStream = async () => {
    if (!testModel) {
      return;
    }

    setStreaming(true);
    setStreamError(null);
    setStreamOutput("");

    try {
      const handle = startCompletionStream(
        {
          provider: provider.id,
          model: testModel,
          messages: [
            {
              role: "user",
              content: "Reply with exactly: Kloster gateway ready.",
            },
          ],
          settings: { maxTokens: 64, temperature: 0 },
        },
        (event) => {
          if (event.type === "text_delta") {
            setStreamOutput((current) => current + event.text);
          } else if (event.type === "completed") {
            setStreaming(false);
            cancelRef.current = null;
            setStreamOutput((current) => current || "(stream completed with no text)");
          } else if (event.type === "error") {
            setStreaming(false);
            cancelRef.current = null;
            setStreamError(event.message);
          }
        },
      );

      cancelRef.current = handle.cancel;
      await handle.started;
    } catch (streamStartError) {
      setStreaming(false);
      cancelRef.current = null;
      setStreamError(toErrorMessage(streamStartError));
    }
  };

  const handleCancelStream = () => {
    void cancelRef.current?.().catch((cancelError: unknown) => {
      setStreamError(toErrorMessage(cancelError));
    });
  };

  return (
    <div className="rounded-lg border border-line bg-white/[0.02]">
      <div className="flex flex-wrap items-start justify-between gap-3 p-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "size-1.5 rounded-full",
                provider.configured ? "bg-success" : "bg-ink-subtle",
              )}
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-foreground">{provider.displayName}</p>
            <Badge variant={provider.configured ? "success" : "neutral"}>
              {provider.configured ? (compatible ? "Endpoint set" : "Key stored") : "Not connected"}
            </Badge>
          </div>
          <p className="mt-1 text-2xs leading-4 text-ink-subtle">{provider.description}</p>
          {provider.baseUrl ? (
            <p
              className="mt-1 truncate font-mono text-[0.65rem] text-ink-subtle"
              title={provider.baseUrl}
            >
              {provider.baseUrl}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {provider.configured ? (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? "Hide models" : "Models & test"}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setEditing((value) => !value);
              setError(null);
              setMessage(null);
            }}
          >
            {provider.configured ? "Update credentials" : "Connect"}
          </Button>
          {provider.configured ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Disconnect ${provider.displayName}`}
              title="Remove stored credentials"
              disabled={busy}
              onClick={() => setConfirmRemove((value) => !value)}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      {message ? (
        <p className="border-t border-line px-3.5 py-2 text-2xs text-success" role="status">
          {message}
        </p>
      ) : null}

      {error ? (
        <p
          className="flex items-start gap-1.5 border-t border-line px-3.5 py-2 text-2xs text-danger"
          role="alert"
        >
          <AlertCircle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}

      {confirmRemove ? (
        <div className="border-t border-danger/20 bg-danger/[0.04] px-3.5 py-2.5">
          <p className="text-2xs leading-4 text-ink-muted">
            Remove the stored key{compatible ? " and endpoint" : ""} for {provider.displayName}?
            This does not affect your provider account or billing.
          </p>
          <div className="mt-2 flex items-center gap-1.5">
            <Button variant="danger" size="sm" onClick={() => void handleDisconnect()}>
              Disconnect
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {editing ? (
        <form
          onSubmit={handleSave}
          className="space-y-2.5 border-t border-line bg-white/[0.015] px-3.5 py-3"
        >
          {compatible ? (
            <label className="block">
              <span className="mb-1 block text-2xs font-medium text-ink-muted">Base URL</span>
              <Input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                aria-label={`${provider.displayName} base URL`}
                placeholder="http://localhost:11434/v1"
                spellCheck={false}
                className="h-8 font-mono text-xs"
              />
            </label>
          ) : null}

          <label className="block">
            <span className="mb-1 block text-2xs font-medium text-ink-muted">
              API key {compatible ? "(optional)" : ""}
            </span>
            <Input
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              aria-label={`${provider.displayName} API key`}
              placeholder={
                provider.configured
                  ? "Enter a new key to replace the stored one"
                  : "Paste the provider API key"
              }
              autoComplete="off"
              spellCheck={false}
              className="h-8 text-xs"
            />
          </label>

          <p className="flex items-start gap-1.5 text-2xs leading-4 text-ink-subtle">
            <ShieldCheck className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
            {provider.configured
              ? "The stored key is never shown. Enter a new one to replace it."
              : "Keys are stored in the OS credential vault, never in the renderer, SQLite, or logs."}
          </p>

          <div className="flex items-center gap-1.5">
            <Button type="submit" variant="primary" size="sm" disabled={!canSubmit}>
              {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {busy ? "Saving & testing…" : "Save & test"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setApiKey("");
                setError(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {expanded && provider.configured ? (
        <div className="border-t border-line px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-foreground">Models</p>
              <p className="text-2xs text-ink-subtle">
                {models.data
                  ? `${models.data.models.length} model${models.data.models.length === 1 ? "" : "s"} · ${
                      models.data.fetchedAt
                        ? `updated ${formatRelativeTime(models.data.fetchedAt)}`
                        : "cached"
                    }`
                  : "Provider catalog"}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleRefreshModels()}
              disabled={refreshing}
            >
              {refreshing ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw aria-hidden="true" />
              )}
              Refresh
            </Button>
          </div>

          {models.isPending ? (
            <p className="mt-2 flex items-center gap-1.5 text-2xs text-ink-subtle">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Loading models from the provider…
            </p>
          ) : null}

          {models.isError ? (
            <p className="mt-2 text-2xs text-danger" role="alert">
              {toErrorMessage(models.error)}
            </p>
          ) : null}

          {models.data && models.data.models.length === 0 ? (
            <p className="mt-2 text-2xs text-ink-subtle">
              The provider returned no usable models. Refresh or check the endpoint.
            </p>
          ) : null}

          {models.data && models.data.models.length > 0 ? (
            <div className="mt-3 space-y-2.5">
              <label className="block">
                <span className="mb-1 block text-2xs font-medium text-ink-muted">Test model</span>
                <select
                  value={testModel}
                  onChange={(event) => setTestModel(event.target.value)}
                  aria-label={`Test model for ${provider.displayName}`}
                  className="h-8 w-full rounded-md border border-line bg-white/[0.03] px-2 text-xs text-foreground focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/15"
                >
                  {models.data.models.map((model) => (
                    <option key={model.id} value={model.id} className="bg-surface">
                      {model.displayName}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void handleStartStream()}
                  disabled={streaming || !testModel}
                >
                  {streaming ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Play aria-hidden="true" />
                  )}
                  {streaming ? "Streaming…" : "Run streaming test"}
                </Button>
                {streaming ? (
                  <Button variant="secondary" size="sm" onClick={handleCancelStream}>
                    <Square aria-hidden="true" />
                    Stop
                  </Button>
                ) : null}
              </div>

              {streamError ? (
                <p className="text-2xs text-danger" role="alert">
                  {streamError}
                </p>
              ) : null}

              <pre className="scrollbar-thin max-h-40 min-h-16 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-[#0b0e13] p-2.5 font-mono text-[0.72rem] leading-5 text-ink-muted">
                {streamOutput || (streaming ? "Waiting for the provider…" : "No output yet.")}
              </pre>

              <p className="text-2xs leading-4 text-ink-subtle">
                One real request to the selected model. Prompt: “Reply with exactly: Kloster gateway
                ready.”
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
