import { Loader2 } from "lucide-react";
import { lazy, Suspense, useEffect } from "react";
import { HomeView } from "@/app/views/home-view";
const ProjectsView = lazy(() =>
  import("@/app/views/projects-view").then((module) => ({ default: module.ProjectsView })),
);
const ChatView = lazy(() =>
  import("@/app/views/chat-view").then((module) => ({ default: module.ChatView })),
);
const SettingsView = lazy(() =>
  import("@/app/views/settings-view").then((module) => ({ default: module.SettingsView })),
);
import { RightPanel } from "@/components/layout/right-panel";
import { Sidebar } from "@/components/layout/sidebar";
import { TopBar } from "@/components/layout/top-bar";
import { useAppShortcuts } from "@/hooks/use-app-shortcuts";
import { useUIStore } from "@/stores/ui-store";

export function AppShell() {
  const view = useUIStore((state) => state.view);
  const reduceMotion = useUIStore((state) => state.reduceMotion);
  const mobileSidebarOpen = useUIStore((state) => state.mobileSidebarOpen);
  const rightPanelOpen = useUIStore((state) => state.rightPanelOpen);
  const setMobileSidebarOpen = useUIStore((state) => state.setMobileSidebarOpen);
  const setRightPanelOpen = useUIStore((state) => state.setRightPanelOpen);
  useAppShortcuts();

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = String(reduceMotion);
  }, [reduceMotion]);

  useEffect(() => {
    if (!mobileSidebarOpen && !rightPanelOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (mobileSidebarOpen) {
          setMobileSidebarOpen(false);
        }

        if (rightPanelOpen) {
          setRightPanelOpen(false);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileSidebarOpen, rightPanelOpen, setMobileSidebarOpen, setRightPanelOpen]);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      <a
        href="#main-workspace"
        className="sr-only z-50 rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to workspace
      </a>

      {mobileSidebarOpen ? (
        <button
          type="button"
          aria-label="Close navigation overlay"
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-40 animate-fade-in bg-black/60 backdrop-blur-[2px] md:hidden"
        />
      ) : null}

      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <main
            id="main-workspace"
            tabIndex={-1}
            className="flex min-w-0 flex-1 flex-col overflow-hidden"
          >
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center">
                  <Loader2
                    className="size-5 animate-spin text-ink-subtle"
                    aria-label="Loading view"
                  />
                </div>
              }
            >
              {view === "home" ? <HomeView /> : null}
              {view === "projects" ? <ProjectsView /> : null}
              {view === "chat" ? <ChatView /> : null}
              {view === "settings" ? <SettingsView /> : null}
            </Suspense>
          </main>
          <RightPanel />
        </div>
      </div>
    </div>
  );
}
