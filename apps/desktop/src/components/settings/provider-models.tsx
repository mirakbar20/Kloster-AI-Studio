import type { ProviderInfo } from "@kloster/ai-protocol";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { aiKeys, useProviderModels } from "@/hooks/use-ai";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { formatRelativeTime } from "@/i18n/format";
import { listProviderModels, startCompletionStream } from "@/services/ai";
import { useUIStore } from "@/stores/ui-store";

/** The models a connected service reported, and one real question to prove that they answer. */
export function ProviderModels({ provider }: { provider: ProviderInfo }) {
  const t = useT();
  const queryClient = useQueryClient();
  const fieldId = useId();
  const catalog = useProviderModels(provider.id);
  const selectedModel = useUIStore((state) => state.selectedModel);
  const [picked, setPicked] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<(() => Promise<boolean>) | null>(null);
  const models = catalog.data?.models ?? [];
  const has = (id: string | null | undefined) => models.some((model) => model.id === id);
  const current = selectedModel?.provider === provider.id ? selectedModel.model : null;
  const testModel = [picked, current].find(has) ?? models[0]?.id ?? "";

  useEffect(() => {
    return () => {
      void cancelRef.current?.();
    };
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);

    try {
      await listProviderModels(provider.id, true);
      await queryClient.invalidateQueries({ queryKey: aiKeys.models(provider.id) });
    } catch (refreshError) {
      setError(describeError(refreshError));
    } finally {
      setRefreshing(false);
    }
  };

  const finishTest = (problem: string | null) => {
    setTesting(false);
    cancelRef.current = null;
    setError(problem);
  };

  const handleTest = async () => {
    setTesting(true);
    setError(null);
    setAnswer("");

    try {
      const handle = startCompletionStream(
        {
          provider: provider.id,
          model: testModel,
          messages: [{ role: "user", content: "Reply with exactly: Kloster gateway ready." }],
          settings: { maxTokens: 2_048 },
        },
        (event) => {
          if (event.type === "text_delta") {
            setAnswer((text) => text + event.text);
          } else if (event.type === "completed") {
            finishTest(null);
            setAnswer((text) => text || t.models.testNoText);
          } else if (event.type === "error") {
            finishTest(describeError(event));
          }
        },
      );

      cancelRef.current = handle.cancel;
      await handle.started;
    } catch (startError) {
      finishTest(describeError(startError));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[0.8125rem] leading-5 text-ink-muted">
          {catalog.data
            ? [
                t.models.modelCount(models.length),
                catalog.data.fetchedAt
                  ? t.models.updated(formatRelativeTime(catalog.data.fetchedAt).toLowerCase())
                  : null,
              ]
                .filter(Boolean)
                .join(", ")
            : t.models.loading}
        </p>
        <Button size="sm" disabled={refreshing} onClick={() => void handleRefresh()}>
          {refreshing ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {t.models.refresh}
        </Button>
      </div>

      {catalog.isError ? (
        <p className="text-[0.8125rem] leading-5 text-danger" role="alert">
          {describeError(catalog.error)}
        </p>
      ) : null}
      {catalog.data && models.length === 0 ? (
        <p className="text-[0.8125rem] leading-5 text-ink-muted">{t.models.noModels}</p>
      ) : null}

      {models.length > 0 ? (
        <div>
          <label htmlFor={fieldId} className="text-[0.8125rem] font-medium text-foreground">
            {t.models.testModel}
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <select
              id={fieldId}
              value={testModel}
              onChange={(event) => setPicked(event.target.value)}
              className="h-9 min-w-0 flex-1 basis-60 rounded-md border border-line bg-surface px-3 text-sm text-foreground focus:border-ring/50 focus:outline-none focus:ring-2 focus:ring-ring/15"
            >
              {models.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.displayName}
                </option>
              ))}
            </select>
            {testing ? (
              <Button
                onClick={() => {
                  void cancelRef.current?.().catch((cancelError: unknown) => {
                    setError(describeError(cancelError));
                  });
                }}
              >
                {t.common.stop}
              </Button>
            ) : (
              <Button onClick={() => void handleTest()}>{t.models.runTest}</Button>
            )}
          </div>
          <p className="mt-2 text-[0.8125rem] leading-5 text-ink-muted">{t.models.testNote}</p>
        </div>
      ) : null}

      {error ? (
        <p className="text-[0.8125rem] leading-5 text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {testing || answer ? (
        <p
          className="whitespace-pre-wrap break-words rounded-lg border border-line bg-surface px-3 py-2 text-sm leading-6 text-foreground"
          role="status"
        >
          {answer || t.models.testing}
        </p>
      ) : null}
    </div>
  );
}
