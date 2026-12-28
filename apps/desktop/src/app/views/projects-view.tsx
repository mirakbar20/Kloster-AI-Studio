import { useState } from "react";
import { ProjectRegistry } from "@/components/projects/project-registry";
import { ProjectWorkspace } from "@/components/projects/project-workspace";
import { Button } from "@/components/ui/button";
import {
  useActiveProject,
  useAddProject,
  useMarkProjectOpened,
  useRemoveProject,
  useRenameProject,
} from "@/hooks/use-projects";
import { useWorkPlaces } from "@/hooks/use-running-work";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";
import type { Project } from "@/types/project";

export function ProjectsView() {
  const { common, projects: t } = useT();
  const desktop = isDesktopRuntime();
  const { project, projects, isPending, isError, error, refetch } = useActiveProject();
  const setActiveProjectId = useUIStore((state) => state.setActiveProjectId);
  const workPlaces = useWorkPlaces();
  const addProjectMutation = useAddProject();
  const renameProjectMutation = useRenameProject();
  const removeProjectMutation = useRemoveProject();
  const markOpenedMutation = useMarkProjectOpened();
  const [actionError, setActionError] = useState<string | null>(null);

  const handleOpenFolder = async () => {
    setActionError(null);

    try {
      await addProjectMutation.mutateAsync();
    } catch (openError) {
      setActionError(describeError(openError));
    }
  };

  const handleSelect = (selected: Project) => {
    setActionError(null);
    setActiveProjectId(selected.id);
    markOpenedMutation.mutate(selected.id, {
      onError: (mutationError) => setActionError(describeError(mutationError)),
    });
  };

  const handleRename = (id: string, name: string) => {
    setActionError(null);
    renameProjectMutation.mutate(
      { id, name },
      { onError: (mutationError) => setActionError(describeError(mutationError)) },
    );
  };

  const handleRemove = (id: string) => {
    if (workPlaces.some((place) => place.projectId === id)) {
      setActionError(t.removeBusy);
      return;
    }

    setActionError(null);
    removeProjectMutation.mutate(id, {
      onError: (mutationError) => setActionError(describeError(mutationError)),
    });
  };

  const queryError = isError ? describeError(error) : null;
  const visibleError = actionError ?? queryError;

  const openFolder = (
    <Button
      variant="primary"
      disabled={!desktop || addProjectMutation.isPending}
      onClick={() => void handleOpenFolder()}
    >
      {addProjectMutation.isPending ? t.opening : t.openFolder}
    </Button>
  );
  const empty = projects.length === 0;

  return (
    <div className="scrollbar-thin h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 pb-12 pt-10 md:px-8 md:pt-14">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground md:text-[1.75rem] md:leading-9">
              {t.title}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-ink-muted">{t.intro}</p>
          </div>
          {empty ? null : openFolder}
        </header>

        {visibleError ? (
          <div
            className="mt-5 flex items-start gap-2 text-[0.8125rem] leading-5 text-danger"
            role="alert"
          >
            <p className="min-w-0 flex-1 py-1.5">{visibleError}</p>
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
              {isError && !actionError ? common.tryAgain : common.dismiss}
            </Button>
          </div>
        ) : null}

        {desktop && isPending && empty ? (
          <p className="mt-8 text-sm text-ink-subtle">{t.loading}</p>
        ) : null}

        {(!desktop || !isPending) && empty ? (
          <section className="mt-8 rounded-xl border border-line px-5 py-5">
            <h2 className="text-[0.9375rem] font-semibold leading-6 text-foreground">
              {desktop ? t.emptyTitle : t.previewTitle}
            </h2>
            <p className="mb-4 mt-1 max-w-xl text-sm leading-6 text-ink-muted">
              {desktop ? t.emptyDetail : t.previewDetail}
            </p>
            {openFolder}
          </section>
        ) : null}

        {empty ? null : (
          <>
            <div className="mt-8 grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
              <ProjectRegistry
                projects={projects}
                activeProjectId={project?.id ?? null}
                onSelect={handleSelect}
                onRename={handleRename}
                onRemove={handleRemove}
              />
              {project ? <ProjectWorkspace key={project.id} project={project} /> : null}
            </div>
            <p className="mt-5 text-[0.8125rem] leading-5 text-ink-subtle">{t.footer}</p>
          </>
        )}
      </div>
    </div>
  );
}
