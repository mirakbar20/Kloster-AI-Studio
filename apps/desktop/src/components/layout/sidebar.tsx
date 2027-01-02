import {
  CircleUser,
  Download,
  FolderClosed,
  Home,
  KeyRound,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings2,
  X,
} from "lucide-react";
import { LogoMark } from "@/components/brand/logo-mark";
import { useWorkPlaces } from "@/hooks/use-running-work";
import { SidebarRow } from "@/components/layout/sidebar-row";
import { SidebarTasks } from "@/components/layout/sidebar-tasks";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAiProviders, useKlosterProvider } from "@/hooks/use-ai";
import { useKlosterAccount, useKlosterProfile } from "@/hooks/use-kloster";
import { useActiveProject } from "@/hooks/use-projects";
import { useAvailableUpdate } from "@/hooks/use-updates";
import { useT, type Messages } from "@/i18n";
import { cn, shortcutLabel } from "@/lib/utils";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

function useModelStatus(t: Messages): { label: string; title?: string } {
  const providers = useAiProviders();
  const selectedModel = useUIStore((state) => state.selectedModel);

  if (!isDesktopRuntime()) {
    return { label: t.shell.modelNeedsApp };
  }

  if (providers.isPending) {
    return { label: t.shell.modelChecking };
  }

  if (providers.isError) {
    return { label: t.shell.modelStatusFailed };
  }

  const configured = providers.data.filter((provider) => provider.configured);

  if (!selectedModel) {
    return { label: configured.length > 0 ? t.shell.chooseModel : t.shell.connectModel };
  }

  const { name } = t.models.providers[selectedModel.provider];

  return configured.some((provider) => provider.id === selectedModel.provider)
    ? { label: t.shell.modelConnected(name), title: selectedModel.displayName }
    : { label: t.shell.modelNotConnected(name) };
}

/** Who is signed in to Kloster. A version without a Kloster server has no such row. */
function AccountRow({ collapsed }: { collapsed: boolean }) {
  const t = useT();
  const provider = useKlosterProvider();
  const signedIn = provider?.configured ?? false;
  const account = useKlosterAccount(signedIn);
  const profile = useKlosterProfile(signedIn);
  const active = useUIStore(
    (state) => state.view === "settings" && state.settingsSection === "account",
  );
  const openSettings = useUIStore((state) => state.openSettings);

  if (!provider) {
    return null;
  }

  const person = signedIn ? profile.data?.name || account.data?.email : undefined;

  return (
    <SidebarRow
      icon={CircleUser}
      picture={signedIn ? profile.data?.picture : null}
      label={person ?? (signedIn ? t.kloster.account : t.kloster.signIn)}
      title={person ? t.kloster.account : undefined}
      active={active}
      collapsed={collapsed}
      onClick={() => openSettings("account")}
    />
  );
}

export function Sidebar() {
  const t = useT();
  const view = useUIStore((state) => state.view);
  const setView = useUIStore((state) => state.setView);
  const collapsed = useUIStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useUIStore((state) => state.toggleSidebar);
  const mobileOpen = useUIStore((state) => state.mobileSidebarOpen);
  const setMobileSidebarOpen = useUIStore((state) => state.setMobileSidebarOpen);
  const startNewTask = useUIStore((state) => state.startNewTask);
  const { project } = useActiveProject();
  const modelStatus = useModelStatus(t);
  const update = useAvailableUpdate();
  const working = useWorkPlaces().length > 0;
  const openSettings = useUIStore((state) => state.openSettings);
  const section = useUIStore((state) => state.settingsSection);
  const collapseLabel = collapsed ? t.shell.expandSidebar : t.shell.collapseSidebar;

  return (
    <aside
      aria-label={t.shell.navigation}
      className={cn(
        "relative flex h-full shrink-0 flex-col border-r border-line bg-sidebar transition-[width,transform,visibility] duration-200 max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:w-[286px] max-md:shadow-panel",
        collapsed ? "md:w-[64px]" : "md:w-[240px]",
        mobileOpen ? "max-md:translate-x-0" : "max-md:invisible max-md:-translate-x-full",
      )}
    >
      <div
        className={cn(
          "flex h-14 shrink-0 items-center gap-3 px-5 pt-1",
          collapsed && "md:justify-center md:px-2",
        )}
      >
        <LogoMark mood={working ? "lit" : "rest"} />
        <p
          className={cn(
            "min-w-0 flex-1 truncate font-display text-[0.6875rem] uppercase text-foreground",
            collapsed && "md:hidden",
          )}
        >
          Kloster
        </p>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label={t.shell.closeNavigation}
          className="inline-flex size-9 items-center justify-center rounded-md text-ink-subtle transition-colors hover:bg-white/[0.05] hover:text-foreground md:hidden"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
        {collapsed ? null : (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label={collapseLabel}
                aria-expanded
                className="-mr-2 hidden size-8 items-center justify-center rounded-md text-ink-subtle transition-colors hover:bg-white/[0.05] hover:text-foreground md:inline-flex"
              >
                <PanelLeftClose className="size-4" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {collapseLabel} ({shortcutLabel("B")})
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      <div className="px-3 pt-2">
        {collapsed ? (
          <div className="mb-2 hidden md:block">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={toggleSidebar}
                  aria-label={collapseLabel}
                  aria-expanded={false}
                  className="flex h-9 w-full items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-white/[0.05] hover:text-foreground"
                >
                  <PanelLeftOpen className="size-4" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                {collapseLabel} ({shortcutLabel("B")})
              </TooltipContent>
            </Tooltip>
          </div>
        ) : null}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={startNewTask}
              aria-label={t.shell.newTask}
              className={cn(
                "group inline-flex h-10 w-full items-center gap-3 rounded-lg border border-line-strong bg-white/[0.055] px-3 text-sm font-medium text-foreground transition-colors hover:bg-white/[0.09]",
                collapsed && "md:justify-center md:px-0",
              )}
            >
              <Plus
                className="size-[1.125rem] shrink-0 transition-transform duration-200 group-hover:rotate-90"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className={cn("min-w-0 truncate", collapsed && "md:hidden")}>
                {t.shell.newTask}
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {t.shell.newTask} ({shortcutLabel("N")})
          </TooltipContent>
        </Tooltip>
      </div>

      <nav aria-label={t.shell.sections} className="space-y-0.5 px-3 pt-3">
        <SidebarRow
          icon={Home}
          label={t.shell.home}
          active={view === "home"}
          collapsed={collapsed}
          onClick={() => setView("home")}
        />
        <SidebarRow
          icon={FolderClosed}
          label={t.shell.projects}
          active={view === "projects"}
          collapsed={collapsed}
          onClick={() => setView("projects")}
        />
      </nav>

      <div className={cn("mt-6 flex min-h-0 flex-1 flex-col px-3", collapsed && "md:hidden")}>
        <SidebarTasks key={project?.id ?? "none"} projectId={project?.id ?? null} />
      </div>

      <div className="mt-auto shrink-0 space-y-0.5 px-3 pb-3 pt-4">
        {update.data ? (
          <SidebarRow
            icon={Download}
            label={t.updates.sidebar(update.data.version)}
            collapsed={collapsed}
            onClick={() => openSettings("updates")}
          />
        ) : null}
        <SidebarRow
          icon={KeyRound}
          label={modelStatus.label}
          title={modelStatus.title}
          collapsed={collapsed}
          onClick={() => openSettings("models")}
        />
        <SidebarRow
          icon={Settings2}
          label={t.shell.settings}
          active={view === "settings" && section !== "account"}
          collapsed={collapsed}
          onClick={() => openSettings("general")}
        />
        <AccountRow collapsed={collapsed} />
      </div>
    </aside>
  );
}
