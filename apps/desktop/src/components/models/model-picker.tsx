import type { ProviderId } from "@kloster/ai-protocol";
import { Loader2 } from "lucide-react";
import { useId, useState } from "react";
import { suggestModel } from "@/components/models/suggest-model";
import { Button } from "@/components/ui/button";
import { useProviderModels } from "@/hooks/use-ai";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { useUIStore } from "@/stores/ui-store";

interface ModelPickerProps {
  provider: ProviderId;
  autoFocus?: boolean;
  onOtherKey: () => void;
}

/** Chooses the model that new tasks use, starting from a sensible suggestion. */
export function ModelPicker({ provider, autoFocus = false, onOtherKey }: ModelPickerProps) {
  const t = useT().models;
  const fieldId = useId();
  const catalog = useProviderModels(provider);
  const setSelectedModel = useUIStore((state) => state.setSelectedModel);
  const [picked, setPicked] = useState<string | null>(null);
  const models = catalog.data?.models ?? [];
  const suggested = suggestModel(provider, models)?.id ?? "";
  const modelId = picked ?? suggested;
  const model = models.find((candidate) => candidate.id === modelId) ?? null;

  const otherKey = (
    <Button variant="ghost" size="lg" onClick={onOtherKey}>
      {t.anotherKey}
    </Button>
  );

  if (catalog.isPending) {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-muted" role="status">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        {t.loading}
      </p>
    );
  }

  if (catalog.isError || models.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-sm leading-6 text-danger" role="alert">
          {catalog.isError ? describeError(catalog.error) : t.noModels}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={() => void catalog.refetch()}>
            {t.refresh}
          </Button>
          {otherKey}
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        if (model) {
          setSelectedModel({ provider, model: model.id, displayName: model.displayName });
        }
      }}
    >
      <p className="text-sm text-success" role="status">
        {t.connected(models.length)}
      </p>
      <label htmlFor={fieldId} className="mt-4 block text-sm font-medium text-foreground">
        {t.pickModel}
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <select
          id={fieldId}
          value={modelId}
          autoFocus={autoFocus}
          onChange={(event) => setPicked(event.target.value)}
          aria-describedby={`${fieldId}-note`}
          className="h-11 min-w-0 flex-1 basis-60 rounded-md border border-line-strong bg-surface px-3 text-sm text-foreground focus:border-ring/50 focus:outline-none focus:ring-2 focus:ring-ring/15"
        >
          {model ? null : <option value="">{t.pickModelNone}</option>}
          {models.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.displayName}
            </option>
          ))}
        </select>
        <Button type="submit" variant="decision" size="lg" disabled={!model}>
          {t.useModel}
        </Button>
        {otherKey}
      </div>
      <p id={`${fieldId}-note`} className="mt-3 text-[0.8125rem] leading-5 text-ink-muted">
        {t.pickModelNote}
      </p>
    </form>
  );
}
