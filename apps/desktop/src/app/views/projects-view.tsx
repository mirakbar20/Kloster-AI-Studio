import {
  AlertCircle,
  Database,
  FolderKanban,
  FolderOpen,
  FolderTree,
  Info,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { ProjectRegistry } from "@/components/projects/project-registry";
import { ProjectWorkspace } from "@/components/projects/project-workspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  useActiveProject,
  useAddProject,
  useMarkProjectOpened,
  useRemoveProject,
  useRenameProject,
} from "@/hooks/use-projects";
import { pickProjectFolder } from "@/services/projects";
import { isDesktopRuntime, toErrorMessage } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";
import type { Project } from "@/types/project";

const CAPABILITIES = [
  {
    icon: ShieldCheck,
    title: "Explicit grants",
    detail: "You pick each folder Kloster can see.",
  },
  {
    icon: FolderTree,
    title: "Scoped file tree",
    detail: "Reads and previews stay inside approved roots.",
  },
  {
    icon: Database,
    title: "Persistent history",
    detail: "Projects and chats live in local SQLite.",
  },
];

export function ProjectsView() {
  const desktop = isDesktopRuntime();
  const { project, projects, isPending, isError, error, refetch } = useActiveProject();
  const setActiveProjectId = useUIStore((state) => state.setActiveProjectId);
  const setView = useUIStore((state) => state.setView);
  const addProjectMutation = useAddProject();
  const renameProjectMutation = useRenameProject();
  const removeProjectMutation = useRemoveProject();
  const markOpenedMutation = useMarkProjectOpened();
  const [actionError, setActionError] = useState<string | null>(null);

  const handleOpenFolder = async () => {
    setActionError(null);

    try {
      const path = await pickProjectFolder();

      if (!path) {
        return;
      }

      await addProjectMutation.mutateAsync(path);
    } catch (openError) {
      setActionError(toErrorMessage(openError));
    }
  };

  const handleSelect = (selected: Project) => {
    setActionError(null);
    setActiveProjectId(selected.id);
    markOpenedMutation.mutate(selected.id, {
      onError: (mutationError) => setActionError(toErrorMessage(mutationError)),
    });
  };

  const handleRename = (id: string, name: string) => {
    setActionError(null);
    renameProjectMutation.mutate(
      { id, name },
      { onError: (mutationError) => setActionError(toErrorMessage(mutationError)) },
    );
  };

  const handleRemove = (id: string) => {
    setActionError(null);
    removeProjectMutation.mutate(id, {
      onError: (mutationError) => setActionError(toErrorMessage(mutationError)),
    });
  };

  const queryError = isError ? toErrorMessage(error) : null;
  const visibleError = actionError ?? queryError;

  return (
    <div className="h-full overflow-y-auto scrollbar-thin">
      <div className="mx-auto w-full max-w-6xl px-6 py-8 md:px-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-2xs font-medium uppercase tracking-[0.16em] text-ink-subtle">
              Workspace
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">Projects</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-ink-muted">
              Every project is an explicit grant. Kloster can only read inside folders you choose,
              and removing a project never deletes your files.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              void handleOpenFolder();
            }}
            disabled={!desktop || addProjectMutation.isPending}
            title={
              desktop
                ? "Choose a folder to register as a project"
                : "Local project access requires the Kloster desktop app"
            }
          >
            {addProjectMutation.isPending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <FolderOpen aria-hidden="true" />
            )}
            {addProjectMutation.isPending ? "Opening…" : "Open folder"}
          </Button>
        </header>

        {!desktop ? (
          <div className="mt-5 flex items-start gap-2 rounded-lg border border-line bg-white/[0.02] px-3 py-2.5 text-xs leading-5 text-ink-muted">
            <Info className="mt-0.5 size-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
            <p>
              Folder grants use the native Tauri shell. Run{" "}
              <span className="font-mono text-ink-muted">pnpm tauri dev</span> to open local
              projects; this browser preview stays read-only and shows no simulated data.
            </p>
          </div>
        ) : null}

        {visibleError ? (
          <div
            className="mt-5 flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/[0.06] px-3 py-2.5 text-xs leading-5 text-danger"
            role="alert"
          >
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <p className="min-w-0 flex-1">{visibleError}</p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setActionError(null);

                if (isError) {
                  refetch();
                }
              }}
            >
              {isError && !actionError ? "Retry" : "Dismiss"}
            </Button>
          </div>
        ) : null}

        {desktop && isPending && projects.length === 0 ? (
          <div className="mt-8 flex items-center gap-2 rounded-xl border border-line bg-white/[0.02] px-4 py-6 text-sm text-ink-muted">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Loading projects…
          </div>
        ) : null}

        {(!desktop || !isPending) && projects.length === 0 ? (
          <div className="flex min-h-[480px] flex-col items-center justify-center gap-8 py-14">
            <EmptyState
              icon={FolderKanban}
              title={
                desktop ? "Your projects live on your machine" : "Open projects on the desktop"
              }
              description={
                desktop
                  ? "Open a folder to grant read-only access. Kloster keeps its registry, chat shells, and settings in a local SQLite database."
                  : "Local project grants are available in the native desktop build. Nothing in this preview is simulated."
              }
              className="animate-rise"
            />

            <div className="grid w-full max-w-2xl gap-2.5 sm:grid-cols-3">
              {CAPABILITIES.map((capability) => {
                const Icon = capability.icon;

                return (
                  <div
                    key={capability.title}
                    className="rounded-lg border border-line bg-white/[0.02] p-3"
                  >
                    <Icon className="size-4 text-ink-muted" aria-hidden="true" />
                    <p className="mt-2 text-xs font-medium text-foreground">{capability.title}</p>
                    <p className="mt-1 text-2xs leading-4 text-ink-subtle">{capability.detail}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent">Local projects · Phase 2</Badge>
              <Button variant="ghost" size="sm" onClick={() => setView("home")}>
                Back to home
              </Button>
            </div>
          </div>
        ) : null}

        {projects.length > 0 ? (
          <div className="mt-6 grid gap-4 pb-8 lg:grid-cols-[300px_minmax(0,1fr)]">
            <div>
              <div className="mb-2 flex items-center justify-between px-0.5">
                <h2 className="text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle">
                  Registry
                </h2>
                <span className="text-2xs text-ink-subtle">{projects.length}</span>
              </div>
              <ProjectRegistry
                projects={projects}
                activeProjectId={project?.id ?? null}
                onSelect={handleSelect}
                onRename={handleRename}
                onRemove={handleRemove}
              />
            </div>

            {project ? <ProjectWorkspace project={project} /> : null}
          </div>
        ) : null}

        <footer className="border-t border-line pt-5 text-2xs leading-5 text-ink-subtle">
          Removing a project updates this registry only. Kloster never deletes files, and all file
          access is validated in Rust against the granted root.
        </footer>
      </div>
    </div>
  );
}
