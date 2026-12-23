import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyNoteProps {
  title: string;
  detail: string;
  /** What the user can do about it. */
  children?: ReactNode;
  className?: string;
}

/** A place with nothing in it yet: what will appear here and what to do. */
export function EmptyNote({ title, detail, children, className }: EmptyNoteProps) {
  return (
    <div className={cn("py-1", className)}>
      <h2 className="text-[0.9375rem] font-semibold leading-6 text-foreground">{title}</h2>
      <p className="mt-1 max-w-md text-[0.8125rem] leading-5 text-ink-muted">{detail}</p>
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  );
}
