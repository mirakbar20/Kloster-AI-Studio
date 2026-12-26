import { Brain, Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useProviderModels } from "@/hooks/use-ai";
import { useT } from "@/i18n";
import { formatRate } from "@/i18n/format";
import { reasoningLevelOf } from "@/lib/reasoning";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";

/** How long the chosen model thinks. Shown only for a model whose service names its levels. */
export function ReasoningMenu({ className }: { className?: string }) {
  const { composer: t, kloster } = useT();
  const selected = useUIStore((state) => state.selectedModel);
  const setSelectedModel = useUIStore((state) => state.setSelectedModel);
  // The other services do not say which levels a model has.
  const known = selected?.provider === "kloster" || selected?.provider === "openrouter";
  const catalog = useProviderModels(known ? selected.provider : null, known);
  const model = known ? catalog.data?.models.find(({ id }) => id === selected.model) : undefined;

  if (!selected || !model?.reasoning) {
    return null;
  }

  const { levels, standard } = model.reasoning;
  const current = reasoningLevelOf(model, selected.reasoning);
  const name = current ? t.reasoningLevels[current] : t.reasoningStandard;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className={cn("shrink-0", className)}
          aria-label={`${t.reasoning}: ${name}`}
          title={`${t.reasoning}: ${name}`}
        >
          <Brain aria-hidden="true" />
          <span className="hidden [@container(min-width:36rem)]:inline">{name}</span>
          <ChevronDown
            className="hidden text-ink-subtle [@container(min-width:36rem)]:block"
            aria-hidden="true"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel>{t.reasoning}</DropdownMenuLabel>
        {levels.map(({ level, taskCost }) => (
          <DropdownMenuItem
            key={level}
            role="menuitemradio"
            aria-checked={level === current}
            onSelect={() =>
              setSelectedModel({
                ...selected,
                reasoning: level === standard ? undefined : level,
              })
            }
          >
            <span className="min-w-0 flex-1">
              {t.reasoningLevels[level]}
              {level === standard ? (
                <span className="text-ink-subtle"> · {t.reasoningStandard}</span>
              ) : null}
            </span>
            {taskCost == null ? null : (
              <span className="shrink-0 text-xs text-ink-subtle">
                <span className="sr-only">{kloster.rateName} </span>
                {formatRate(taskCost)}
              </span>
            )}
            <Check
              className={cn("size-3.5 shrink-0 text-foreground", level !== current && "invisible")}
              aria-hidden="true"
            />
          </DropdownMenuItem>
        ))}
        <p className="px-2.5 pb-1 pt-1 text-xs leading-4 text-ink-subtle">{t.reasoningNote}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
