import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PanelSectionProps {
  id?: string;
  title: string;
  /** A short state beside the heading. */
  aside?: ReactNode;
  children: ReactNode;
}

/** One titled part of the task panel. */
export function PanelSection({ id, title, aside, children }: PanelSectionProps) {
  const headingId = useId();

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="space-y-3 border-t border-line pt-4 text-[0.8125rem] leading-5 text-ink-muted"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={headingId} className="text-sm font-semibold text-foreground">
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** The result of the last action: an error is announced at once, a notice politely. */
export function PanelMessage({
  tone,
  children,
}: {
  tone: "error" | "notice";
  children: string | null | undefined;
}) {
  if (!children) {
    return null;
  }

  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "whitespace-pre-wrap break-words text-[0.8125rem] leading-5",
        tone === "error" ? "text-danger" : "text-foreground",
      )}
    >
      {children}
    </p>
  );
}

interface PanelItem {
  id: string;
  title: string;
  state: ReactNode;
}

/** Changes or commands of a task. The chosen one is shown in full below the list. */
export function PanelItemList({
  label,
  items,
  selectedId,
  onSelect,
}: {
  label: string;
  items: PanelItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="divide-y divide-line overflow-hidden rounded-lg border border-line"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={item.id === selectedId}
          onClick={() => onSelect(item.id)}
          className={cn(
            "block w-full px-3 py-2 text-left transition-colors focus-visible:outline-offset-[-2px]",
            item.id === selectedId ? "bg-white/[0.06]" : "hover:bg-white/[0.03]",
          )}
        >
          <span className="block truncate font-mono text-xs text-foreground" title={item.title}>
            {item.title}
          </span>
          <span className="mt-0.5 block text-xs">{item.state}</span>
        </button>
      ))}
    </div>
  );
}
