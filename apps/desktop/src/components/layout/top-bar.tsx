import { ChevronRight, FolderClosed, Menu, PanelRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useActiveProject } from "@/hooks/use-projects";
import { shortcutLabel } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";
import type { WorkspaceView } from "@/types/workspace";

const VIEW_TITLES: Record<WorkspaceView, string> = {
  home: "Home",
  projects: "Projects",
  chat: "Chat",
  settings: "Settings",
};

export function TopBar() {
  const view = useUIStore((state) => state.view);
  const rightPanelOpen = useUIStore((state) => state.rightPanelOpen);
  const setView = useUIStore((state) => state.setView);
  const setMobileSidebarOpen = useUIStore((state) => state.setMobileSidebarOpen);
  const toggleRightPanel = useUIStore((state) => state.toggleRightPanel);
  const { project } = useActiveProject();

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-background/85 px-3 backdrop-blur md:px-4">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Open navigation"
        onClick={() => setMobileSidebarOpen(true)}
        className="md:hidden"
      >
        <Menu className="size-4" aria-hidden="true" />
      </Button>

      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setView("projects")}
          aria-label={`Switch project: ${project?.name ?? "No project"}`}
          className="inline-flex min-w-0 items-center gap-1.5 rounded-md border border-line bg-white/[0.03] px-2 py-1 text-xs text-ink-muted transition-colors hover:border-line-strong hover:text-foreground"
        >
          <FolderClosed className="size-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
          <span className="truncate" title={project?.rootPath}>
            {project?.name ?? "No project"}
          </span>
        </button>
        <ChevronRight className="size-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
        <span className="truncate text-sm font-medium text-foreground">{VIEW_TITLES[view]}</span>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <Badge variant="outline" className="hidden gap-1.5 lg:inline-flex">
          <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
          {`v${__APP_VERSION__}`}
        </Badge>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={rightPanelOpen ? "secondary" : "ghost"}
              size="icon-sm"
              aria-label={rightPanelOpen ? "Close context panel" : "Open context panel"}
              aria-pressed={rightPanelOpen}
              onClick={toggleRightPanel}
            >
              <PanelRight className="size-4" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {rightPanelOpen ? "Close context panel" : "Open context panel"} ·{" "}
            {shortcutLabel("Shift+B")}
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
