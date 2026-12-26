import { Check, ChevronDown } from "lucide-react";
import { Helper } from "@/components/brand/helper";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useT } from "@/i18n";
import { WORKSPACE_MODES } from "@/lib/workspace-config";
import { cn } from "@/lib/utils";
import type { WorkspaceMode } from "@/types/workspace";

interface ModeChoiceProps {
  value: WorkspaceMode;
  onChange: (mode: WorkspaceMode) => void;
}

/** Shows only the chosen way of working. The menu says in one line what each of them may do. */
export function ModeMenu({ value, onChange }: ModeChoiceProps) {
  const t = useT().composer;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="shrink-0 px-2.5"
          aria-label={`${t.mode}: ${t.modes[value].name}`}
          title={t.modes[value].line}
        >
          {t.modes[value].name}
          <ChevronDown className="text-ink-subtle" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80">
        <DropdownMenuLabel>{t.mode}</DropdownMenuLabel>
        {WORKSPACE_MODES.map((mode) => (
          <DropdownMenuItem
            key={mode}
            role="menuitemradio"
            aria-checked={mode === value}
            className="items-center gap-3"
            onSelect={() => onChange(mode)}
          >
            <Helper mode={mode} className="shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-foreground">{t.modes[mode].name}</span>
              <span className="mt-0.5 block text-[0.8125rem] leading-[1.125rem]">
                {t.modes[mode].line}
              </span>
            </span>
            <Check
              className={cn("size-4 shrink-0 text-foreground", mode !== value && "invisible")}
              aria-hidden="true"
            />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The same choice in settings, where all of them are in view. */
export function ModeTabs({ value, onChange }: ModeChoiceProps) {
  const t = useT().composer;

  return (
    <SegmentedControl
      options={WORKSPACE_MODES.map((mode) => ({
        value: mode,
        label: t.modes[mode].name,
        hint: t.modes[mode].line,
      }))}
      value={value}
      onChange={onChange}
      ariaLabel={t.mode}
    />
  );
}
