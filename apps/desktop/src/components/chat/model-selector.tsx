import type { ProviderId } from "@kloster/ai-protocol";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAiProviders, useProviderModels } from "@/hooks/use-ai";
import { useT } from "@/i18n";
import { cn } from "@/lib/utils";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

export function ModelSelector({
  variant = "ghost",
  className,
}: {
  variant?: "ghost" | "secondary";
  className?: string;
}) {
  const t = useT();
  const desktop = isDesktopRuntime();
  const providers = useAiProviders();
  const selectedModel = useUIStore((state) => state.selectedModel);
  const setSelectedModel = useUIStore((state) => state.setSelectedModel);
  const openSettings = useUIStore((state) => state.openSettings);
  const [open, setOpen] = useState(false);
  const [expandedProvider, setExpandedProvider] = useState<ProviderId | null>(null);
  const models = useProviderModels(expandedProvider, open && expandedProvider !== null);
  const configuredProviders = (providers.data ?? []).filter((provider) => provider.configured);

  useEffect(() => {
    if (!open) {
      return;
    }

    if (
      expandedProvider &&
      configuredProviders.some((provider) => provider.id === expandedProvider)
    ) {
      return;
    }

    setExpandedProvider(selectedModel?.provider ?? configuredProviders[0]?.id ?? null);
  }, [configuredProviders, expandedProvider, open, selectedModel?.provider]);

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          title={selectedModel?.displayName}
          className={cn("min-w-0 px-3", className)}
        >
          <span className="max-w-48 truncate">
            {t.composer.model}: {selectedModel?.displayName ?? t.composer.noModel}
          </span>
          <ChevronDown className="text-ink-subtle" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="max-h-96 w-72 overflow-y-auto scrollbar-thin">
        <DropdownMenuLabel>{t.composer.modelList}</DropdownMenuLabel>

        {!desktop ? <DropdownMenuItem disabled>{t.common.desktopOnly}</DropdownMenuItem> : null}

        {desktop && providers.isPending ? (
          <DropdownMenuItem disabled>{t.composer.loadingConnections}</DropdownMenuItem>
        ) : null}

        {desktop && providers.isError ? (
          <DropdownMenuItem disabled>{t.composer.connectionsFailed}</DropdownMenuItem>
        ) : null}

        {desktop && providers.data && configuredProviders.length === 0 ? (
          <DropdownMenuItem disabled>{t.composer.noConnections}</DropdownMenuItem>
        ) : null}

        {configuredProviders.map((provider) => {
          const expanded = expandedProvider === provider.id;

          return (
            <div key={provider.id}>
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault();
                  setExpandedProvider(expanded ? null : provider.id);
                }}
                className="justify-between"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{t.models.providers[provider.id].name}</span>
                </span>
                {expanded ? (
                  <ChevronDown className="size-3.5 text-ink-subtle" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-3.5 text-ink-subtle" aria-hidden="true" />
                )}
              </DropdownMenuItem>

              {expanded ? (
                <div
                  className="pb-1"
                  role="group"
                  aria-label={t.composer.modelsOf(t.models.providers[provider.id].name)}
                >
                  {models.isPending ? (
                    <DropdownMenuItem disabled className="pl-6">
                      {t.composer.loadingModels}
                    </DropdownMenuItem>
                  ) : null}

                  {models.isError ? (
                    <>
                      <DropdownMenuItem disabled className="pl-6">
                        {t.composer.modelsFailed}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="pl-6"
                        onSelect={() => {
                          setOpen(false);
                          openSettings("models");
                        }}
                      >
                        {t.composer.openSettings}
                      </DropdownMenuItem>
                    </>
                  ) : null}

                  {models.data && models.data.models.length === 0 ? (
                    <DropdownMenuItem disabled className="pl-6">
                      {t.composer.noModels}
                    </DropdownMenuItem>
                  ) : null}

                  {models.data?.models.map((model) => {
                    const active =
                      selectedModel?.provider === provider.id && selectedModel.model === model.id;

                    return (
                      <DropdownMenuItem
                        key={model.id}
                        className="pl-6"
                        onSelect={() => {
                          setSelectedModel({
                            provider: provider.id,
                            model: model.id,
                            displayName: model.displayName,
                          });
                          setOpen(false);
                        }}
                      >
                        <span className="min-w-0 flex-1 truncate">{model.displayName}</span>
                        {active ? (
                          <Check className="size-3.5 text-foreground" aria-hidden="true" />
                        ) : null}
                      </DropdownMenuItem>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}

        {configuredProviders.length > 0 ? (
          <p className="px-2.5 pb-1 pt-1 text-xs leading-4 text-ink-subtle">
            {t.composer.modelsNote}
          </p>
        ) : null}

        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            setOpen(false);
            openSettings("models");
          }}
        >
          {t.composer.manageModels}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
