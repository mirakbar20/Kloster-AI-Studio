import { Menu, PanelRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useActiveProject } from "@/hooks/use-projects";
import { useT } from "@/i18n";
import { cn, shortcutLabel } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";

function PanelToggle({ className }: { className?: string }) {
  const t = useT().shell;
  const open = useUIStore((state) => state.rightPanelOpen);
  const toggle = useUIStore((state) => state.toggleRightPanel);
  const label = open ? t.closePanel : t.openPanel;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant={open ? "secondary" : "ghost"}
          size="icon"
          aria-label={label}
          aria-pressed={open}
          onClick={toggle}
          className={className}
        >
          <PanelRight aria-hidden="true" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {label} ({shortcutLabel("Shift+B")})
      </TooltipContent>
    </Tooltip>
  );
}

/** Only narrow windows need a bar. Wide ones keep the navigation in the sidebar. */
export function TopBar() {
  const t = useT().shell;
  const view = useUIStore((state) => state.view);
  const setMobileSidebarOpen = useUIStore((state) => state.setMobileSidebarOpen);
  const { project } = useActiveProject();
  const titles = { home: t.home, projects: t.projects, chat: t.task, settings: t.settings };

  return (
    <header
      className={cn(
        "z-20 flex shrink-0 items-center gap-2 border-line px-3",
        "max-md:h-14 max-md:border-b max-md:bg-background md:absolute md:right-3 md:top-3 md:p-0",
      )}
    >
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.openNavigation}
        onClick={() => setMobileSidebarOpen(true)}
        className="size-9 md:hidden"
      >
        <Menu aria-hidden="true" />
      </Button>
      <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground md:hidden">
        {view === "chat" || view === "home" ? (project?.name ?? titles[view]) : titles[view]}
      </p>
      <PanelToggle className="max-md:size-9" />
    </header>
  );
}
