import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  children?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center text-center", className)}>
      <div className="relative mb-5 flex size-14 items-center justify-center rounded-2xl border border-dashed border-line-strong bg-white/[0.02]">
        <div className="absolute inset-0 rounded-2xl bg-accent/[0.05] blur-xl" aria-hidden="true" />
        <Icon className="relative size-6 text-ink-muted" aria-hidden="true" />
      </div>
      <h2 className="text-balance text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-2 max-w-md text-balance text-sm leading-6 text-ink-muted">{description}</p>
      {children ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{children}</div>
      ) : null}
    </div>
  );
}
