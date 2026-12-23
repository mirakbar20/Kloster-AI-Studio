import { Loader2 } from "lucide-react";
import { ProviderCard } from "@/components/settings/provider-card";
import { Button } from "@/components/ui/button";
import { useAiProviders } from "@/hooks/use-ai";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { isDesktopRuntime } from "@/services/tauri";

export function ProviderSettings() {
  const t = useT();
  const providers = useAiProviders();

  if (!isDesktopRuntime()) {
    return <p className="text-sm leading-6 text-ink-muted">{t.models.needsApp}</p>;
  }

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

  return (
    <ul className="divide-y divide-line border-t border-line">
      {providers.data.map((provider) => (
        <ProviderCard key={provider.id} provider={provider} />
      ))}
    </ul>
  );
}
