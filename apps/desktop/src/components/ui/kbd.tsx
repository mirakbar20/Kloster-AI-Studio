import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-white/[0.04] px-1.5 font-sans text-2xs text-ink-subtle",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
