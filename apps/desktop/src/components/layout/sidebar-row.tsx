import type { LucideIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface SidebarRowProps {
  icon: LucideIcon;
  /** Shown in place of the icon, for example the picture of a person. */
  picture?: string | null;
  label: string;
  /** Read out and shown on hover in place of the label, for example with a model name. */
  title?: string;
  active?: boolean;
  collapsed: boolean;
  onClick: () => void;
}

export function SidebarRow({
  icon: Icon,
  picture,
  label,
  title,
  active = false,
  collapsed,
  onClick,
}: SidebarRowProps) {
  const row = (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-label={title ? `${label}, ${title}` : label}
      title={collapsed ? undefined : title}
      className={cn(
        "flex min-h-9 w-full items-center gap-3 rounded-lg px-3 text-sm transition-colors",
        active
          ? "bg-white/[0.07] text-foreground"
          : "text-ink-muted hover:bg-white/[0.035] hover:text-foreground",
        collapsed && "md:justify-center md:px-0",
      )}
    >
      {picture ? (
        <img src={picture} alt="" className="size-[1.125rem] shrink-0 rounded-full object-cover" />
      ) : (
        <Icon className="size-[1.125rem] shrink-0" strokeWidth={1.75} aria-hidden="true" />
      )}
      <span className={cn("min-w-0 flex-1 truncate text-left", collapsed && "md:hidden")}>
        {label}
      </span>
    </button>
  );

  if (!collapsed) {
    return row;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{row}</TooltipTrigger>
      <TooltipContent side="right">{title ?? label}</TooltipContent>
    </Tooltip>
  );
}
