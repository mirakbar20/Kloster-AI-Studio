import type { ProviderId, ProviderInfo } from "@kloster/ai-protocol";
import { Loader2 } from "lucide-react";
import { useId, useState } from "react";
import { ConnectForm } from "@/components/models/connect-form";
import { ModelPicker } from "@/components/models/model-picker";
import { Button } from "@/components/ui/button";
import { useAiProviders } from "@/hooks/use-ai";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { cn } from "@/lib/utils";

const ORDER: ProviderId[] = [
  "kloster",
  "anthropic",
  "openai",
  "google",
  "openrouter",
  "ollama",
  "openai-compatible",
];

function ProviderChoice({
  providers,
  selected,
  onSelect,
}: {
  providers: ProviderInfo[];
  selected: ProviderId;
  onSelect: (provider: ProviderId) => void;
}) {
  const t = useT().models;
  const groupName = useId();

  return (
    <fieldset>
      <legend className="sr-only">{t.whichModel}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {providers.map(({ id }) => (
          <label
            key={id}
            className={cn(
              "flex min-h-[3.75rem] cursor-pointer flex-col justify-center rounded-lg border px-3 py-2 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring/70",
              id === selected
                ? "border-foreground bg-white/[0.07]"
                : "border-line-strong bg-surface hover:border-ink-subtle",
            )}
          >
            <input
              type="radio"
              name={groupName}
              value={id}
              checked={id === selected}
              onChange={() => onSelect(id)}
              className="sr-only"
            />
            <span className="text-sm font-medium text-foreground">{t.providers[id].choice}</span>
            <span className="text-xs leading-4 text-ink-muted">{t.providers[id].maker}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Whose model, its key, and which of its models: everything needed before the first task. */
export function ConnectModel() {
  const t = useT();
  const providers = useAiProviders();
  const [chosen, setChosen] = useState<ProviderId | null>(null);
  const [changingKey, setChangingKey] = useState(false);
  const [justConnected, setJustConnected] = useState(false);

  if (providers.isPending) {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        {t.models.checkingVault}
      </p>
    );
  }

  if (providers.isError) {
    return (
      <div className="space-y-3">
        <p className="text-sm leading-6 text-danger" role="alert">
          {describeError(providers.error)}
        </p>
        <Button onClick={() => void providers.refetch()}>{t.common.tryAgain}</Button>
      </div>
    );
  }

  const known = ORDER.flatMap((id) => providers.data.filter((provider) => provider.id === id));
  const provider =
    known.find(({ id }) => id === chosen) ??
    known.find(({ configured }) => configured) ??
    known.find(({ id }) => id === "kloster") ??
    known.find(({ id }) => id === "openai") ??
    known[0];

  if (!provider) {
    return null;
  }

  return (
    <div className="space-y-5">
      <ProviderChoice
        providers={known}
        selected={provider.id}
        onSelect={(id) => {
          setChosen(id);
          setChangingKey(false);
          setJustConnected(false);
        }}
      />
      {provider.configured && !changingKey ? (
        <ModelPicker
          key={provider.id}
          provider={provider.id}
          autoFocus={justConnected}
          onOtherKey={provider.id === "ollama" ? undefined : () => setChangingKey(true)}
        />
      ) : (
        <ConnectForm
          key={provider.id}
          provider={provider}
          onConnected={() => {
            setChosen(provider.id);
            setChangingKey(false);
            setJustConnected(true);
          }}
          onCancel={provider.configured ? () => setChangingKey(false) : undefined}
        />
      )}
    </div>
  );
}
