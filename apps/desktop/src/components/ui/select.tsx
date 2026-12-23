import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

/** The system list, with one look for its closed field on every system. */
export function Select({ className, ...props }: ComponentPropsWithRef<"select">) {
  return (
    <select
      className={cn(
        "select-arrow h-9 rounded-md border border-line bg-surface pl-3 pr-9 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-50 focus:border-ring/50 focus:outline-none focus:ring-2 focus:ring-ring/15",
        className,
      )}
      {...props}
    />
  );
}
