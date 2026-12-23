import { SegmentedControl } from "@/components/ui/segmented-control";
import { useT } from "@/i18n";
import { WORKSPACE_MODES } from "@/lib/workspace-config";
import { cn } from "@/lib/utils";
import type { WorkspaceMode } from "@/types/workspace";

interface ModeChoiceProps {
  value: WorkspaceMode;
  onChange: (mode: WorkspaceMode) => void;
}

/** Each way of working with one line about what it may do. */
export function ModeCards({ value, onChange }: ModeChoiceProps) {
  const t = useT().composer;

  return (
    <div role="group" aria-label={t.mode} className="grid gap-2 sm:grid-cols-3">
      {WORKSPACE_MODES.map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onChange(mode)}
          className={cn(
            "flex flex-col rounded-lg border px-3 py-2.5 text-left transition-colors",
            mode === value
              ? "border-foreground bg-white/[0.07]"
              : "border-line hover:border-line-strong",
          )}
        >
          <span className="block text-sm font-medium text-foreground">{t.modes[mode].name}</span>
          <span className="mt-0.5 block text-[0.8125rem] leading-[1.125rem] text-ink-muted">
            {t.modes[mode].line}
          </span>
        </button>
      ))}
    </div>
  );
}

/** The same choice in a conversation, where there is less room. The line moves to the tooltip. */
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
