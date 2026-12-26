import { Loader2 } from "lucide-react";
import { lazy, Suspense, useEffect } from "react";
import { HomeView } from "@/app/views/home-view";
import { SetupView } from "@/app/views/setup-view";
import { RightPanel } from "@/components/layout/right-panel";
import { Sidebar } from "@/components/layout/sidebar";
import { TopBar } from "@/components/layout/top-bar";
import { useAppShortcuts } from "@/hooks/use-app-shortcuts";
import { useT } from "@/i18n";
import { setSystemDialogLanguage } from "@/services/system-dialogs";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

const loadProjects = () => import("@/app/views/projects-view");
const loadChat = () => import("@/app/views/chat-view");
const loadSettings = () => import("@/app/views/settings-view");
const ProjectsView = lazy(() =>
  loadProjects().then(({ ProjectsView: View }) => ({ default: View })),
);
const ChatView = lazy(() => loadChat().then(({ ChatView: View }) => ({ default: View })));
const SettingsView = lazy(() =>
  loadSettings().then(({ SettingsView: View }) => ({ default: View })),
);

/** Fetched after the first screen is up, so the first visit to a view does not show a spinner. */
const VIEW_PRELOAD_DELAY_MS = 800;

export function AppShell() {
  const { common, shell: t } = useT();
  const view = useUIStore((state) => state.view);
  const language = useUIStore((state) => state.language);
  const setupDone = useUIStore((state) => state.setupDone);
  const reduceMotion = useUIStore((state) => state.reduceMotion);
  const mobileSidebarOpen = useUIStore((state) => state.mobileSidebarOpen);
  const rightPanelOpen = useUIStore((state) => state.rightPanelOpen);
  const setMobileSidebarOpen = useUIStore((state) => state.setMobileSidebarOpen);
  const setRightPanelOpen = useUIStore((state) => state.setRightPanelOpen);
  useAppShortcuts();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      // A failed preload is not a problem yet: opening the view loads it again.
      void Promise.allSettled([loadChat(), loadProjects(), loadSettings()]);
    }, VIEW_PRELOAD_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = String(reduceMotion);
  }, [reduceMotion]);

  useEffect(() => {
    document.documentElement.lang = language;

    if (isDesktopRuntime()) {
      void setSystemDialogLanguage(language);
    }
  }, [language]);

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

  if (view === "home" && !setupDone && isDesktopRuntime()) {
    return <SetupView />;
  }

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      <a
        href="#main-workspace"
        className="sr-only z-50 rounded-md bg-foreground px-3 py-2 text-sm text-background focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        {t.skipToContent}
      </a>

      {mobileSidebarOpen ? (
        <button
          type="button"
          aria-label={t.closeNavigationOverlay}
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-40 animate-fade-in bg-black/60 md:hidden"
        />
      ) : null}

      <Sidebar />

      <div className="relative flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main
          id="main-workspace"
          tabIndex={-1}
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <Suspense
            fallback={
              <div className="flex h-full animate-fade-in-late items-center justify-center">
                <Loader2
                  className="size-5 animate-spin text-ink-subtle"
                  role="img"
                  aria-label={common.loadingView}
                />
              </div>
            }
          >
            <div key={view} className="flex min-h-0 min-w-0 flex-1 animate-rise flex-col">
              {view === "home" ? <HomeView /> : null}
              {view === "projects" ? <ProjectsView /> : null}
              {view === "chat" ? <ChatView /> : null}
              {view === "settings" ? <SettingsView /> : null}
            </div>
          </Suspense>
        </main>
      </div>

      <RightPanel />
    </div>
  );
}
