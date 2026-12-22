import type { ProviderId } from "@kloster/ai-protocol";
import { Check, ChevronDown, ChevronRight, Sparkles } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

export function ModelSelector({ className }: { className?: string }) {
  const desktop = isDesktopRuntime();
  const providers = useAiProviders();
  const selectedModel = useUIStore((state) => state.selectedModel);
  const setSelectedModel = useUIStore((state) => state.setSelectedModel);
  const setView = useUIStore((state) => state.setView);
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
          variant="ghost"
          size="sm"
          aria-label={
            selectedModel ? `Select model: ${selectedModel.displayName}` : "Select model: No model"
          }
          className={cn("gap-1.5 px-2 text-ink-muted", className)}
          title={selectedModel ? selectedModel.displayName : "No model selected"}
        >
          <Sparkles className="size-3.5 text-ink-subtle" aria-hidden="true" />
          <span className="hidden max-w-36 truncate sm:inline">
            {selectedModel ? selectedModel.displayName : "No model"}
          </span>
          <ChevronDown className="size-3 text-ink-subtle" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="max-h-96 w-72 overflow-y-auto scrollbar-thin">
        <DropdownMenuLabel>Model access</DropdownMenuLabel>

        {!desktop ? <DropdownMenuItem disabled>Desktop app required</DropdownMenuItem> : null}

        {desktop && providers.isPending ? (
          <DropdownMenuItem disabled>Loading providers…</DropdownMenuItem>
        ) : null}

        {desktop && providers.isError ? (
          <DropdownMenuItem disabled>Provider status unavailable</DropdownMenuItem>
        ) : null}

        {desktop && providers.data && configuredProviders.length === 0 ? (
          <DropdownMenuItem disabled>No provider connected</DropdownMenuItem>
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
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      selectedModel?.provider === provider.id ? "bg-foreground" : "bg-success",
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">{provider.displayName}</span>
                </span>
                {expanded ? (
                  <ChevronDown className="size-3.5 text-ink-subtle" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-3.5 text-ink-subtle" aria-hidden="true" />
                )}
              </DropdownMenuItem>

              {expanded ? (
                <div className="pb-1" role="group" aria-label={`${provider.displayName} models`}>
                  {models.isPending ? (
                    <DropdownMenuItem disabled className="pl-6">
                      Loading models…
                    </DropdownMenuItem>
                  ) : null}

                  {models.isError ? (
                    <>
                      <DropdownMenuItem disabled className="pl-6">
                        Could not load models
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="pl-6"
                        onSelect={() => {
                          setOpen(false);
                          setView("settings");
                        }}
                      >
                        Open provider settings…
                      </DropdownMenuItem>
                    </>
                  ) : null}

                  {models.data && models.data.models.length === 0 ? (
                    <DropdownMenuItem disabled className="pl-6">
                      No models available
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
          <p className="px-2.5 pb-1 pt-1 text-2xs leading-4 text-ink-subtle">
            Model lists are provider-reported; unsupported models fail when used.
          </p>
        ) : null}

        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            setOpen(false);
            setView("settings");
          }}
        >
          Manage providers…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
