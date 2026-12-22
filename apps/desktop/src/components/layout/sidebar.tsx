import {
  ChevronRight,
  FolderKanban,
  Home,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sparkles,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { useDeferredValue, useState } from "react";
import { LogoMark } from "@/components/brand/logo-mark";
import { Kbd } from "@/components/ui/kbd";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useChats } from "@/hooks/use-chats";
import { useAiProviders } from "@/hooks/use-ai";
import { useMessageSearch } from "@/hooks/use-messages";
import { useActiveProject } from "@/hooks/use-projects";
import { cn, formatRelativeTime, shortcutLabel } from "@/lib/utils";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

const NAV_ITEMS: { view: "home" | "projects"; label: string; icon: LucideIcon }[] = [
  { view: "home", label: "Home", icon: Home },
  { view: "projects", label: "Projects", icon: FolderKanban },
];

interface SidebarRowProps {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  collapsed: boolean;
  onClick: () => void;
}

function SidebarRow({ icon: Icon, label, active = false, collapsed, onClick }: SidebarRowProps) {
  const row = (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-label={label}
      className={cn(
        "group relative flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
        active
          ? "bg-white/[0.06] text-foreground"
          : "text-ink-muted hover:bg-white/[0.035] hover:text-foreground",
        collapsed && "md:justify-center md:px-0",
      )}
    >
      <span
        className={cn(
          "absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent transition-opacity",
          active ? "opacity-100" : "opacity-0",
        )}
        aria-hidden="true"
      />
      <Icon
        className={cn(
          "size-4 shrink-0",
          active ? "text-accent" : "text-ink-subtle group-hover:text-ink-muted",
        )}
        aria-hidden="true"
      />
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
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

export function Sidebar() {
  const view = useUIStore((state) => state.view);
  const setView = useUIStore((state) => state.setView);
  const collapsed = useUIStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useUIStore((state) => state.toggleSidebar);
  const mobileOpen = useUIStore((state) => state.mobileSidebarOpen);
  const setMobileSidebarOpen = useUIStore((state) => state.setMobileSidebarOpen);
  const activeChatId = useUIStore((state) => state.activeChatId);
  const setActiveChatId = useUIStore((state) => state.setActiveChatId);
  const startNewTask = useUIStore((state) => state.startNewTask);
  const selectedModel = useUIStore((state) => state.selectedModel);
  const desktop = isDesktopRuntime();
  const providers = useAiProviders();
  const configuredProviders = (providers.data ?? []).filter((provider) => provider.configured);
  const selectedProvider = selectedModel
    ? (configuredProviders.find((provider) => provider.id === selectedModel.provider) ?? null)
    : null;
  const knownProvider = selectedModel
    ? ((providers.data ?? []).find((provider) => provider.id === selectedModel.provider) ?? null)
    : null;
  const { project } = useActiveProject();
  const chats = useChats(project?.id ?? null);
  const [conversationQuery, setConversationQuery] = useState("");

  let modelStatusTitle: string;
  let modelStatusDetail: string;

  if (!desktop) {
    modelStatusTitle = "Desktop app required";
    modelStatusDetail = "Providers connect in the desktop app";
  } else if (providers.isPending) {
    modelStatusTitle = "Checking providers…";
    modelStatusDetail = "Reading OS credential vault";
  } else if (providers.isError) {
    modelStatusTitle = "Provider status unavailable";
    modelStatusDetail = "Open settings to retry";
  } else if (selectedModel && selectedProvider) {
    modelStatusTitle = selectedModel.displayName;
    modelStatusDetail = `${selectedProvider.displayName} connected`;
  } else if (selectedModel) {
    modelStatusTitle = "Selected model unavailable";
    modelStatusDetail = knownProvider
      ? `${knownProvider.displayName} not connected`
      : `${selectedModel.provider} not configured`;
  } else if (configuredProviders.length > 0) {
    modelStatusTitle = "No model selected";
    modelStatusDetail = `${configuredProviders.length} provider${
      configuredProviders.length === 1 ? "" : "s"
    } connected`;
  } else {
    modelStatusTitle = "No provider connected";
    modelStatusDetail = "Add a provider key in settings";
  }

  const normalizedQuery = conversationQuery.trim().toLowerCase();
  const deferredQuery = useDeferredValue(conversationQuery).trim();
  const messageSearch = useMessageSearch(
    project?.id ?? null,
    deferredQuery.length >= 2 ? deferredQuery : null,
  );
  const messageHits = messageSearch.data ?? [];
  const visibleChats = (chats.data ?? []).filter((chat) =>
    chat.title.toLowerCase().includes(normalizedQuery),
  );

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        "relative flex h-full shrink-0 flex-col border-r border-line bg-sidebar transition-[width,transform] duration-200 max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:w-[286px] max-md:shadow-panel",
        collapsed ? "md:w-[64px]" : "md:w-[280px]",
        mobileOpen ? "max-md:translate-x-0" : "max-md:-translate-x-full",
      )}
    >
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-line/70 px-3",
          collapsed && "md:justify-center md:px-2",
        )}
      >
        <LogoMark className="size-7 shrink-0" />
        <div className={cn("min-w-0 flex-1 pl-2.5", collapsed && "md:hidden")}>
          <p className="truncate text-sm font-semibold tracking-tight text-foreground">Kloster</p>
          <p className="truncate text-2xs leading-4 text-ink-subtle">AI coding workspace</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close navigation"
          className="inline-flex size-7 items-center justify-center rounded-md text-ink-subtle transition-colors hover:bg-white/[0.05] hover:text-foreground md:hidden"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="absolute -right-3 top-[46px] z-10 hidden md:block">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              className="flex size-6 items-center justify-center rounded-full border border-line bg-sidebar text-ink-subtle shadow-sm transition-colors hover:border-line-strong hover:text-foreground"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-3.5" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-3.5" aria-hidden="true" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {collapsed ? "Expand sidebar" : "Collapse sidebar"} · {shortcutLabel("B")}
          </TooltipContent>
        </Tooltip>
      </div>

      <div className={cn("px-2.5 pt-3", collapsed && "md:px-2")}>
        <button
          type="button"
          onClick={startNewTask}
          className={cn(
            "inline-flex h-9 w-full items-center justify-start gap-2 rounded-md bg-accent px-3 text-sm font-medium text-accent-foreground shadow-sm transition-colors hover:bg-accent-strong",
            collapsed && "md:justify-center md:px-0",
          )}
        >
          <Plus className="size-4 shrink-0" aria-hidden="true" />
          <span className={cn(collapsed && "md:hidden")}>New task</span>
          <Kbd
            className={cn(
              "ml-auto border-accent-foreground/20 bg-accent-foreground/10 text-accent-foreground",
              collapsed && "md:hidden",
            )}
          >
            {shortcutLabel("N")}
          </Kbd>
        </button>
      </div>

      <nav aria-label="Workspace" className="px-2.5 pt-3">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map((item) => (
            <li key={item.view}>
              <SidebarRow
                icon={item.icon}
                label={item.label}
                active={view === item.view}
                collapsed={collapsed}
                onClick={() => setView(item.view)}
              />
            </li>
          ))}
        </ul>
      </nav>

      <div className={cn("mt-5 flex min-h-0 flex-1 flex-col px-2.5", collapsed && "md:hidden")}>
        <div className="flex items-center justify-between px-0.5">
          <p className="text-2xs font-medium uppercase tracking-[0.14em] text-ink-subtle">Recent</p>
          <span className="text-2xs text-ink-subtle">{chats.data?.length ?? 0}</span>
        </div>
        <div className="relative mt-2.5">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-subtle"
            aria-hidden="true"
          />
          <Input
            value={conversationQuery}
            onChange={(event) => setConversationQuery(event.target.value)}
            placeholder="Search chats and messages"
            aria-label="Search chats and messages"
            className="h-8 pl-8 text-xs"
          />
        </div>
        <div className="scrollbar-thin mt-2 flex-1 overflow-y-auto">
          {!project ? (
            <div className="rounded-md border border-dashed border-line px-3 py-4 text-center">
              <p className="text-xs text-ink-subtle">No conversations yet</p>
              <p className="mt-1 text-2xs leading-4 text-ink-subtle">
                Open a project to keep chat shells for its root.
              </p>
            </div>
          ) : null}
          {project && chats.isPending ? (
            <p className="px-2 py-2 text-2xs text-ink-subtle">Loading conversations…</p>
          ) : null}
          {project && chats.isError ? (
            <p className="px-2 py-2 text-2xs text-danger" role="alert">
              Could not load conversations.
            </p>
          ) : null}
          {project && chats.data && visibleChats.length === 0 && messageHits.length === 0 ? (
            <div className="rounded-md border border-dashed border-line px-3 py-4 text-center">
              <p className="text-xs text-ink-subtle">
                {normalizedQuery ? "No matches" : "No conversations yet"}
              </p>
              <p className="mt-1 text-2xs leading-4 text-ink-subtle">
                {normalizedQuery ? "Try a different search." : "Create a chat from the Chat view."}
              </p>
            </div>
          ) : null}
          {project && visibleChats.length > 0 ? (
            <ul className="space-y-0.5" aria-label="Recent conversations">
              {visibleChats.map((chat) => {
                const active = chat.id === activeChatId;

                return (
                  <li key={chat.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveChatId(chat.id);
                        setView("chat");
                      }}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/50",
                        active
                          ? "bg-accent/10 text-foreground"
                          : "text-ink-muted hover:bg-white/[0.04] hover:text-foreground",
                      )}
                    >
                      <MessageSquareText
                        className={cn(
                          "size-3.5 shrink-0",
                          active ? "text-accent" : "text-ink-subtle",
                        )}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 truncate">{chat.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {project &&
          deferredQuery.length >= 2 &&
          (messageSearch.isPending || messageSearch.isError || messageHits.length > 0) ? (
            <div className="mt-3 border-t border-line/70 pt-2">
              <p className="px-1 text-2xs font-medium uppercase tracking-[0.14em] text-ink-subtle">
                Messages
              </p>
              {messageSearch.isPending ? (
                <p className="px-2 py-1 text-2xs text-ink-subtle">Searching…</p>
              ) : null}
              {messageSearch.isError ? (
                <p className="px-2 py-1 text-2xs text-danger" role="alert">
                  Message search failed.
                </p>
              ) : null}
              {messageHits.length > 0 ? (
                <ul className="mt-1 space-y-0.5" aria-label="Message search results">
                  {messageHits.map((hit) => (
                    <li key={hit.messageId}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveChatId(hit.chatId);
                          setView("chat");
                        }}
                        className="w-full rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/50"
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-2xs font-medium text-ink-muted">
                            {hit.chatTitle}
                          </span>
                          <span className="shrink-0 text-2xs text-ink-subtle">
                            {formatRelativeTime(hit.createdAt)}
                          </span>
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-2xs leading-4 text-ink-subtle">
                          {hit.snippet}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}{" "}
        </div>
      </div>

      {collapsed ? <div className="hidden flex-1 md:block" aria-hidden="true" /> : null}

      <div className="mt-auto shrink-0 border-t border-line/70 p-2.5">
        <button
          type="button"
          onClick={() => setView("settings")}
          title={`${modelStatusTitle} — ${modelStatusDetail}`}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-white/[0.035]",
            collapsed && "md:justify-center md:px-0",
          )}
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-white/[0.03]">
            <Sparkles
              className={cn(
                "size-3.5",
                selectedModel && selectedProvider ? "text-success" : "text-ink-subtle",
              )}
              aria-hidden="true"
            />
          </span>
          <span className={cn("min-w-0 flex-1", collapsed && "md:hidden")}>
            <span className="block truncate text-xs text-foreground">{modelStatusTitle}</span>
            <span className="block truncate text-2xs text-ink-subtle">{modelStatusDetail}</span>
          </span>
          <ChevronRight
            className={cn("size-3.5 shrink-0 text-ink-subtle", collapsed && "md:hidden")}
            aria-hidden="true"
          />
        </button>

        <SidebarRow
          icon={Settings}
          label="Settings"
          active={view === "settings"}
          collapsed={collapsed}
          onClick={() => setView("settings")}
        />

        <button
          type="button"
          onClick={() => setView("settings")}
          className={cn(
            "mt-1 flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-white/[0.035]",
            collapsed && "md:justify-center md:px-0",
          )}
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line bg-white/[0.04]">
            <UserRound className="size-3.5 text-ink-muted" aria-hidden="true" />
          </span>
          <span className={cn("min-w-0 flex-1", collapsed && "md:hidden")}>
            <span className="block truncate text-xs text-foreground">Local workspace</span>
            <span className="block truncate text-2xs text-ink-subtle">No cloud account</span>
          </span>
        </button>
      </div>
    </aside>
  );
}
