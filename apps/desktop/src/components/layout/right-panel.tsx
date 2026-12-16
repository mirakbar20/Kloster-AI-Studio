import {
  CheckCheck,
  FolderClosed,
  GitBranch,
  GitCompareArrows,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { DiffViewer } from "@/components/changes/diff-viewer";
import { CommandPanel } from "@/components/commands/command-panel";
import { GitPanel } from "@/components/git/git-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useActiveProject } from "@/hooks/use-projects";
import {
  useApplyStagedChange,
  useRejectStagedChange,
  useStagedChange,
  useStagedChanges,
} from "@/hooks/use-staged-changes";
import { getModeDefinition, DEFAULT_CONTEXT_EXCLUSIONS } from "@/lib/workspace-config";
import { cn } from "@/lib/utils";
import { toErrorMessage } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

function PanelSection({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-line bg-white/[0.02] p-3.5">
      <h2 className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle">
        <Icon className="size-3.5" aria-hidden="true" />
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function RightPanel() {
  const open = useUIStore((state) => state.rightPanelOpen);
  const tab = useUIStore((state) => state.rightPanelTab);
  const setTab = useUIStore((state) => state.setRightPanelTab);
  const setOpen = useUIStore((state) => state.setRightPanelOpen);
  const setView = useUIStore((state) => state.setView);
  const mode = useUIStore((state) => state.composerMode);
  const modeDefinition = getModeDefinition(mode);
  const ModeIcon = modeDefinition.icon;
  const { project } = useActiveProject();
  const stagedChanges = useStagedChanges(project?.id ?? null);
  const changes = useMemo(() => stagedChanges.data ?? [], [stagedChanges.data]);
  const [selectedChangeId, setSelectedChangeId] = useState<string | null>(null);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [acceptAllBusy, setAcceptAllBusy] = useState(false);
  const selectedChange = useStagedChange(selectedChangeId);
  const applyChange = useApplyStagedChange(project?.id ?? null);
  const rejectChange = useRejectStagedChange(project?.id ?? null);
  const changeBusy = applyChange.isPending || rejectChange.isPending || acceptAllBusy;

  const handleAcceptAll = async () => {
    if (changes.length === 0 || changeBusy) {
      return;
    }

    setChangeError(null);
    setAcceptAllBusy(true);

    try {
      for (const change of [...changes]) {
        await applyChange.mutateAsync(change.id);
      }
      setSelectedChangeId(null);
    } catch (error) {
      setChangeError(toErrorMessage(error));
    } finally {
      setAcceptAllBusy(false);
    }
  };

  useEffect(() => {
    if (changes.length === 0) {
      if (selectedChangeId) {
        setSelectedChangeId(null);
      }
      return;
    }

    if (!selectedChangeId || !changes.some((change) => change.id === selectedChangeId)) {
      setSelectedChangeId(changes[0].id);
    }
  }, [changes, selectedChangeId]);

  if (!open) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close context panel overlay"
        onClick={() => setOpen(false)}
        className="fixed inset-x-0 bottom-0 top-14 z-30 animate-fade-in bg-black/50 backdrop-blur-[2px] xl:hidden"
      />
      <aside
        aria-label="Context and changes"
        className="flex h-full w-[336px] shrink-0 animate-fade-in flex-col border-l border-line bg-surface/70 backdrop-blur-xl max-xl:fixed max-xl:bottom-0 max-xl:right-0 max-xl:top-14 max-xl:z-40 max-xl:shadow-panel"
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-3">
          <div
            role="group"
            aria-label="Workspace panel tabs"
            className="scrollbar-thin flex min-w-0 items-center gap-1 overflow-x-auto"
          >
            <button
              type="button"
              aria-pressed={tab === "context"}
              onClick={() => setTab("context")}
              className={cn(
                "shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                tab === "context"
                  ? "bg-white/[0.06] text-foreground"
                  : "text-ink-muted hover:text-foreground",
              )}
            >
              Context
            </button>
            <button
              type="button"
              aria-pressed={tab === "changes"}
              onClick={() => setTab("changes")}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                tab === "changes"
                  ? "bg-white/[0.06] text-foreground"
                  : "text-ink-muted hover:text-foreground",
              )}
            >
              Changes
              <span className="rounded-full border border-line bg-white/[0.03] px-1.5 text-2xs text-ink-subtle">
                {changes.length}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={tab === "commands"}
              onClick={() => setTab("commands")}
              className={cn(
                "shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                tab === "commands"
                  ? "bg-white/[0.06] text-foreground"
                  : "text-ink-muted hover:text-foreground",
              )}
            >
              Commands
            </button>
            <button
              type="button"
              aria-pressed={tab === "git"}
              onClick={() => setTab("git")}
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                tab === "git"
                  ? "bg-white/[0.06] text-foreground"
                  : "text-ink-muted hover:text-foreground",
              )}
            >
              <GitBranch className="size-3.5" aria-hidden="true" />
              Git
            </button>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label="Close context panel"
            onClick={() => setOpen(false)}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="scrollbar-thin flex-1 overflow-y-auto p-3">
          {tab === "context" ? (
            <div className="space-y-3">
              <PanelSection icon={FolderClosed} title="Project">
                {project ? (
                  <>
                    <p
                      className="truncate text-sm font-medium text-foreground"
                      title={project.name}
                    >
                      {project.name}
                    </p>
                    <p
                      className="mt-1 truncate font-mono text-2xs text-ink-subtle"
                      title={project.rootPath}
                    >
                      {project.rootPath}
                    </p>
                    <div className="mt-2">
                      <Badge variant="success">Read-only grant</Badge>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-3 w-full"
                      onClick={() => setView("projects")}
                    >
                      Browse project files
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium text-foreground">No project open</p>
                    <p className="mt-1 text-xs leading-5 text-ink-muted">
                      Grant Kloster access to a local folder to build project context.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-3 w-full"
                      onClick={() => setView("projects")}
                    >
                      Browse projects
                    </Button>
                  </>
                )}
              </PanelSection>

              <PanelSection icon={ModeIcon} title="Working mode">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {modeDefinition.label}
                  </span>
                  <Badge variant="accent">{modeDefinition.permission}</Badge>
                </div>
                <p className="mt-1.5 text-xs leading-5 text-ink-muted">{modeDefinition.summary}</p>
              </PanelSection>

              <PanelSection icon={ShieldCheck} title="Context policy">
                <p className="text-xs leading-5 text-ink-muted">
                  These paths stay out of model context by default. The Rust context/tool layer
                  enforces exclusions.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {DEFAULT_CONTEXT_EXCLUSIONS.map((pattern) => (
                    <span
                      key={pattern}
                      className="rounded border border-line bg-white/[0.03] px-1.5 py-0.5 font-mono text-[0.65rem] text-ink-subtle"
                    >
                      {pattern}
                    </span>
                  ))}
                </div>
              </PanelSection>
            </div>
          ) : tab === "changes" ? (
            <div className="space-y-3">
              {!project ? (
                <div className="flex min-h-[280px] items-center justify-center">
                  <EmptyState
                    icon={GitCompareArrows}
                    title="Open a project"
                    description="Select a project to review proposed file changes."
                  />
                </div>
              ) : stagedChanges.isPending ? (
                <p className="text-xs text-ink-subtle">Loading proposed changes…</p>
              ) : stagedChanges.isError ? (
                <p className="text-xs text-danger" role="alert">
                  {toErrorMessage(stagedChanges.error)}
                </p>
              ) : changes.length === 0 ? (
                <div className="flex min-h-[300px] flex-col items-center justify-center">
                  <EmptyState
                    icon={GitCompareArrows}
                    title="No pending changes"
                    description="Agent or Edit mode changes appear here. Every write needs your explicit approval."
                  >
                    <Badge variant="success">Review gate active</Badge>
                  </EmptyState>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-2xs text-ink-subtle">
                      {changes.length} pending {changes.length === 1 ? "change" : "changes"}
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleAcceptAll()}
                      disabled={changeBusy}
                    >
                      <CheckCheck className="size-3.5" aria-hidden="true" />
                      Accept all
                    </Button>
                  </div>
                  <div className="space-y-1" aria-label="Pending file changes">
                    {changes.map((change) => {
                      const active = change.id === selectedChangeId;
                      const variant =
                        change.changeKind === "delete"
                          ? "danger"
                          : change.changeKind === "create"
                            ? "success"
                            : "accent";

                      return (
                        <button
                          key={change.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setSelectedChangeId(change.id);
                            setChangeError(null);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors",
                            active
                              ? "border-accent/35 bg-accent/[0.06]"
                              : "border-line bg-white/[0.02] hover:border-line-strong",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="size-1.5 shrink-0 rounded-full bg-warning"
                              aria-hidden="true"
                            />
                            <span className="truncate font-mono text-2xs text-ink-muted">
                              {change.relativePath}
                            </span>
                          </span>
                          <Badge variant={variant}>{change.changeKind}</Badge>
                        </button>
                      );
                    })}
                  </div>

                  {changeError ? (
                    <p
                      className="rounded-md border border-danger/25 bg-danger/[0.05] px-2.5 py-1.5 text-2xs leading-4 text-danger"
                      role="alert"
                    >
                      {changeError}
                    </p>
                  ) : null}

                  {selectedChange.isPending ? (
                    <p className="text-xs text-ink-subtle">Loading diff…</p>
                  ) : null}

                  {selectedChange.isError ? (
                    <p className="text-xs text-danger" role="alert">
                      {toErrorMessage(selectedChange.error)}
                    </p>
                  ) : null}

                  {selectedChange.data ? (
                    <DiffViewer
                      detail={selectedChange.data}
                      busy={changeBusy}
                      error={changeError}
                      onAccept={() => {
                        if (!selectedChangeId) {
                          return;
                        }

                        setChangeError(null);
                        applyChange.mutate(selectedChangeId, {
                          onSuccess: () => setSelectedChangeId(null),
                          onError: (error) => setChangeError(toErrorMessage(error)),
                        });
                      }}
                      onReject={() => {
                        if (!selectedChangeId) {
                          return;
                        }

                        setChangeError(null);
                        rejectChange.mutate(selectedChangeId, {
                          onSuccess: () => setSelectedChangeId(null),
                          onError: (error) => setChangeError(toErrorMessage(error)),
                        });
                      }}
                    />
                  ) : null}
                </>
              )}
            </div>
          ) : tab === "commands" ? (
            project ? (
              <CommandPanel projectId={project.id} />
            ) : (
              <div className="flex min-h-[280px] items-center justify-center">
                <EmptyState
                  icon={GitCompareArrows}
                  title="Open a project"
                  description="Select a project to review terminal commands."
                />
              </div>
            )
          ) : tab === "git" ? (
            project ? (
              <GitPanel projectId={project.id} />
            ) : (
              <div className="flex min-h-[280px] items-center justify-center">
                <EmptyState
                  icon={GitBranch}
                  title="Open a project"
                  description="Select the top-level folder of a Git repository to inspect changes."
                />
              </div>
            )
          ) : null}
        </div>
      </aside>
    </>
  );
}
