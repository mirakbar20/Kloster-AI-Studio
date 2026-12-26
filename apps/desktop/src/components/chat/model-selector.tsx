import type { ModelInfo, ProviderId } from "@kloster/ai-protocol";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { groupModels, groupTitle } from "@/components/models/group-models";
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
import { formatRate } from "@/i18n/format";
import { taskCostOf } from "@/lib/reasoning";
import { cn } from "@/lib/utils";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

export function ModelSelector({
  variant = "ghost",
  short = false,
  className,
}: {
  variant?: "ghost" | "secondary";
  /** Shows only the name of the chosen model; the word "Model" stays for screen readers. */
  short?: boolean;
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
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const groups = groupModels(models.data?.models ?? []);
  const selectedGroup = groups?.find((group) =>
    group.models.some(
      ({ model }) =>
        selectedModel?.provider === expandedProvider && selectedModel?.model === model.id,
    ),
  );
  const openGroup = expandedGroup ?? selectedGroup?.id ?? null;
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

  const modelItem = (provider: ProviderId, model: ModelInfo, label: string, indent: string) => {
    const active = selectedModel?.provider === provider && selectedModel.model === model.id;
    const taskCost = taskCostOf(model, active ? selectedModel.reasoning : undefined);

    return (
      <DropdownMenuItem
        key={model.id}
        className={indent}
        title={label}
        onSelect={() => {
          if (!active) {
            setSelectedModel({ provider, model: model.id, displayName: model.displayName });
          }
          setOpen(false);
        }}
      >
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {taskCost === null ? null : (
          <span className="shrink-0 text-xs text-ink-subtle">
            <span className="sr-only">{t.kloster.rateName} </span>
            {formatRate(taskCost)}
          </span>
        )}
        {active ? <Check className="size-3.5 text-foreground" aria-hidden="true" /> : null}
      </DropdownMenuItem>
    );
  };

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setExpandedGroup(null);
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant={variant}
          title={selectedModel?.displayName}
          className={cn("min-w-0 px-3", className)}
        >
          <span className="min-w-0 max-w-72 truncate">
            <span className={short && selectedModel ? "sr-only" : undefined}>
              {t.composer.model}:{" "}
            </span>
            {selectedModel?.displayName ?? t.composer.noModel}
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
                  setExpandedGroup(null);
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

                  {groups
                    ? groups.map((group) => {
                        const groupOpen = group.id === openGroup;

                        return (
                          <div key={group.id}>
                            <DropdownMenuItem
                              className="justify-between pl-6"
                              aria-expanded={groupOpen}
                              onSelect={(event) => {
                                event.preventDefault();
                                setExpandedGroup(groupOpen ? "" : group.id);
                              }}
                            >
                              <span className="min-w-0 flex-1 truncate">
                                {groupTitle(group, {
                                  ...t.models,
                                  forFreeCredits: t.kloster.freeGroup,
                                })}
                              </span>
                              <span className="text-xs text-ink-subtle">{group.models.length}</span>
                              {groupOpen ? (
                                <ChevronDown
                                  className="size-3.5 text-ink-subtle"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ChevronRight
                                  className="size-3.5 text-ink-subtle"
                                  aria-hidden="true"
                                />
                              )}
                            </DropdownMenuItem>
                            {groupOpen
                              ? group.models.map(({ model, label }) =>
                                  modelItem(provider.id, model, label, "pl-10"),
                                )
                              : null}
                          </div>
                        );
                      })
                    : models.data?.models.map((model) =>
                        modelItem(provider.id, model, model.displayName, "pl-6"),
                      )}
                </div>
              ) : null}
            </div>
          );
        })}

        {configuredProviders.length > 0 ? (
          <p className="px-2.5 pb-1 pt-1 text-xs leading-4 text-ink-subtle">
            {t.composer.modelsNote}
            {expandedProvider === "kloster" ? ` ${t.kloster.rateNote}` : null}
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
