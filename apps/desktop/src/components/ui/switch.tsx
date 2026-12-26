import { cn } from "@/lib/utils";

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  "aria-label": string;
  disabled?: boolean;
}

export function Switch({ checked, onCheckedChange, disabled, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={props["aria-label"]}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150",
        checked ? "border-foreground bg-foreground" : "border-line-strong bg-white/[0.08]",
        disabled && "opacity-50",
      )}
    >
      <span
        className={cn(
          "pointer-events-none absolute left-0.5 top-0.5 block size-3.5 rounded-full shadow-sm transition-[transform,background-color] duration-150",
          checked ? "translate-x-4 bg-background" : "bg-white",
        )}
      />
    </button>
  );
}
