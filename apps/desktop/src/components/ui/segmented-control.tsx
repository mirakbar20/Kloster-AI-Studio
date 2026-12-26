import { useSlidingMark } from "@/hooks/use-sliding-mark";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  const group = useSlidingMark<HTMLDivElement>(value);

  return (
    <div
      ref={group}
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex items-center gap-0.5 rounded-lg border border-line bg-black/20 p-0.5",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            title={option.hint ?? option.label}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative inline-flex h-8 items-center rounded-md px-3 text-[0.8125rem] font-medium transition-colors",
              active ? "text-foreground" : "text-ink-muted hover:text-foreground",
            )}
          >
            {active ? (
              <span
                data-mark
                aria-hidden="true"
                className="absolute inset-0 origin-top-left rounded-md bg-white/[0.08] shadow-sm"
              />
            ) : null}
            <span className="relative">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
