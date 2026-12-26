import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "scrollbar-thin block w-full resize-y rounded-md border border-line bg-white/[0.03] px-3 py-2 text-sm leading-6 text-foreground transition-colors placeholder:text-ink-subtle hover:border-line-strong focus:border-ring/50 focus:outline-none focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
