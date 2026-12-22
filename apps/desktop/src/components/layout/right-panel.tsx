import {
  AlertCircle,
  CheckCheck,
  FolderClosed,
  GitBranch,
  GitCompareArrows,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { DiffViewer } from "@/components/changes/diff-viewer";
import { CommandPanel } from "@/components/commands/command-panel";
import {
  DurableWorkflowPanel,
  type DurableWorkflowResumeResult,
} from "@/components/durable/durable-workflow-panel";
import { GitPanel } from "@/components/git/git-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useActiveDurableRun } from "@/hooks/use-active-durable-run";
import { invalidateDurableWorkflow } from "@/hooks/use-durable-workflow";
import { messageKeys } from "@/hooks/use-messages";
import { useActiveProject } from "@/hooks/use-projects";
import {
  useApplyStagedChange,
  useRejectStagedChange,
  useStagedChange,
  useStagedChanges,
} from "@/hooks/use-staged-changes";
import { getModeDefinition, DEFAULT_CONTEXT_EXCLUSIONS } from "@/lib/workspace-config";
import { cn } from "@/lib/utils";
import { appendMessage } from "@/services/messages";
import { toErrorMessage } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";
import type {
  DurableAgentRun,
  DurableAttentionSummary,
} from "@/types/durable-agent";

interface DurableAttentionTotals {
  pendingApprovals: number;
  pendingExecutions: number;
  unknownCount: number;
  interrupted: boolean;
  count: number;
}

function needsAttention(row: DurableAttentionSummary): boolean {
  return (
    row.pendingApprovals > 0 ||
    row.pendingExecutions > 0 ||
    row.unknownCount > 0 ||
    row.interrupted ||
    row.status === "awaiting_approval" ||
    row.status === "awaiting_operation_results" ||
    row.status === "interrupted"
  );
}

function summarizeAttentionRows(rows: DurableAttentionSummary[]): DurableAttentionTotals {
  let pendingApprovals = 0;
  let pendingExecutions = 0;
  let unknownCount = 0;
  let interrupted = false;
  let count = 0;

  for (const row of rows) {
    if (!needsAttention(row)) {
      continue;
    }

    const rowCount = row.pendingApprovals + row.pendingExecutions + row.unknownCount;
    pendingApprovals += row.pendingApprovals;
    pendingExecutions += row.pendingExecutions;
    unknownCount += row.unknownCount;
    interrupted = interrupted || row.interrupted;
    count += rowCount > 0 ? rowCount : 1;
  }

  return { pendingApprovals, pendingExecutions, unknownCount, interrupted, count };
}

function countPhrase(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function activeRunNeedsAttention(run: DurableAgentRun | null): boolean {
  return (
    run !== null &&
    (run.status === "awaiting_approval" ||
      run.status === "awaiting_operation_results" ||
      run.status === "interrupted")
  );
}

function durableReviewStatus(
  attention: DurableAttentionTotals,
  activeRun: DurableAgentRun | null,
): string {
  if (attention.interrupted || activeRun?.status === "interrupted") {
    return "Agent interrupted";
  }

  if (attention.pendingApprovals > 0 || activeRun?.status === "awaiting_approval") {
    return "Awaiting approval";
  }

  if (attention.pendingExecutions > 0 || activeRun?.status === "awaiting_operation_results") {
    return "Awaiting operation results";
  }

  if (attention.unknownCount > 0) {
    return "Unresolved unknown outcome";
  }

  if (activeRun) {
    return `Agent ${activeRun.status.replace(/_/g, " ")}`;
  }

  return "Agent needs review";
}

function DurableReviewNotice({
  status,
  runGoal,
  pendingApprovals,
  pendingExecutions,
  unknownCount,
  onReview,
}: {
  status: string;
  runGoal: string | null;
  pendingApprovals: number;
  pendingExecutions: number;
  unknownCount: number;
  onReview: () => void;
}) {
  return (
    <section
      aria-label="Durable agent review"
      className="space-y-2 rounded-lg border border-warning/30 bg-warning/[0.06] p-3"
    >
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-medium text-foreground">{status}</p>
          {runGoal ? (
            <p className="truncate text-2xs text-ink-muted" title={runGoal}>
              {runGoal}
            </p>
          ) : null}
        </div>
      </div>
      {pendingApprovals > 0 || pendingExecutions > 0 || unknownCount > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {pendingApprovals > 0 ? (
            <Badge variant="warning">
              {countPhrase(pendingApprovals, "approval")} pending
            </Badge>
          ) : null}
          {pendingExecutions > 0 ? (
            <Badge variant="accent">
              {countPhrase(pendingExecutions, "operation")} pending or active
            </Badge>
          ) : null}
          {unknownCount > 0 ? (
            <Badge variant="danger">{unknownCount} unresolved/unknown</Badge>
          ) : null}
        </div>
      ) : null}
      <Button variant="secondary" size="sm" onClick={onReview}>
        Review in Agent
      </Button>
    </section>
  );
}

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
  const queryClient = useQueryClient();
  const open = useUIStore((state) => state.rightPanelOpen);
  const tab = useUIStore((state) => state.rightPanelTab);
  const setTab = useUIStore((state) => state.setRightPanelTab);
  const setOpen = useUIStore((state) => state.setRightPanelOpen);
  const setView = useUIStore((state) => state.setView);
  const activeChatId = useUIStore((state) => state.activeChatId);
  const mode = useUIStore((state) => state.composerMode);
  const modeDefinition = getModeDefinition(mode);
  const ModeIcon = modeDefinition.icon;
  const { project } = useActiveProject();
  const activeDurable = useActiveDurableRun(activeChatId, project?.id ?? null);
  const projectAttention = useMemo(
    () => summarizeAttentionRows(activeDurable.attention),
    [activeDurable.attention],
  );
  const chatAttention = useMemo<DurableAttentionTotals>(() => {
    const rows = activeChatId
      ? summarizeAttentionRows(
          activeDurable.attention.filter((row) => row.chatId === activeChatId),
        )
      : summarizeAttentionRows([]);
    const pendingApprovals = Math.max(rows.pendingApprovals, activeDurable.pendingApprovals);
    const pendingExecutions = Math.max(rows.pendingExecutions, activeDurable.pendingExecutions);
    const unknownCount = Math.max(rows.unknownCount, activeDurable.unknownCount);
    const interrupted = rows.interrupted || activeDurable.interrupted;
    const count = Math.max(
      rows.count,
      pendingApprovals + pendingExecutions + unknownCount,
      interrupted ? 1 : 0,
    );

    return { pendingApprovals, pendingExecutions, unknownCount, interrupted, count };
  }, [
    activeChatId,
    activeDurable.attention,
    activeDurable.interrupted,
    activeDurable.pendingApprovals,
    activeDurable.pendingExecutions,
    activeDurable.unknownCount,
  ]);
  const activeRun = activeDurable.activeRun;
  const hasDurableAttention =
    chatAttention.pendingApprovals > 0 ||
    chatAttention.pendingExecutions > 0 ||
    chatAttention.unknownCount > 0 ||
    chatAttention.interrupted ||
    activeRunNeedsAttention(activeRun);
  const durableReviewStatusLabel = durableReviewStatus(chatAttention, activeRun);
  const stagedChanges = useStagedChanges(project?.id ?? null);
  const changes = useMemo(() => stagedChanges.data ?? [], [stagedChanges.data]);
  const changesBadgeCount = changes.length + chatAttention.pendingApprovals;
  const commandsBadgeCount = hasDurableAttention ? Math.max(chatAttention.count, 1) : 0;
  const [selectedChangeId, setSelectedChangeId] = useState<string | null>(null);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [acceptAllBusy, setAcceptAllBusy] = useState(false);
  const selectedChange = useStagedChange(selectedChangeId);
  const applyChange = useApplyStagedChange(project?.id ?? null);
  const rejectChange = useRejectStagedChange(project?.id ?? null);
  const changeBusy = applyChange.isPending || rejectChange.isPending || acceptAllBusy;

  const handleDurableResumed = async (result: DurableWorkflowResumeResult) => {
    try {
      if (result.status === "completed" && result.summary) {
        await appendMessage({
          chatId: result.run.chatId,
          role: "assistant",
          content: result.summary,
          provider: result.run.provider,
          modelId: result.run.modelId,
          status: "complete",
          attachments: [],
        });
        await queryClient.invalidateQueries({
          queryKey: messageKeys.chat(result.run.chatId),
        });
      }
    } finally {
      await invalidateDurableWorkflow(queryClient, {
        projectId: result.run.projectId ?? project?.id ?? null,
        chatId: result.run.chatId,
        runId: result.run.id,
      });
    }
  };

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
              <span
                className={cn(
                  "rounded-full border px-1.5 text-2xs",
                  chatAttention.pendingApprovals > 0
                    ? "border-warning/30 bg-warning/10 text-warning"
                    : "border-line bg-white/[0.03] text-ink-subtle",
                )}
              >
                {changesBadgeCount}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={tab === "commands"}
              onClick={() => setTab("commands")}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                tab === "commands"
                  ? "bg-white/[0.06] text-foreground"
                  : "text-ink-muted hover:text-foreground",
              )}
            >
              Commands
              {commandsBadgeCount > 0 ? (
                <span className="rounded-full border border-warning/30 bg-warning/10 px-1.5 text-2xs text-warning">
                  {commandsBadgeCount}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              aria-pressed={tab === "workflow"}
              onClick={() => setTab("workflow")}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                tab === "workflow"
                  ? "bg-white/[0.06] text-foreground"
                  : "text-ink-muted hover:text-foreground",
              )}
            >
              Agent
              {projectAttention.count > 0 ? (
                <span className="rounded-full border border-warning/30 bg-warning/10 px-1.5 text-2xs text-warning">
                  {projectAttention.count}
                </span>
              ) : null}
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
                      <Badge variant="success">Scoped project grant</Badge>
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
              {hasDurableAttention ? (
                <DurableReviewNotice
                  status={durableReviewStatusLabel}
                  runGoal={activeRun?.goal ?? null}
                  pendingApprovals={chatAttention.pendingApprovals}
                  pendingExecutions={chatAttention.pendingExecutions}
                  unknownCount={chatAttention.unknownCount}
                  onReview={() => setTab("workflow")}
                />
              ) : null}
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
                hasDurableAttention ? null : (
                  <div className="flex min-h-[300px] flex-col items-center justify-center">
                    <EmptyState
                      icon={GitCompareArrows}
                      title="No pending changes"
                      description="Agent or Edit mode changes appear here. Every write needs your explicit approval."
                    >
                      <Badge variant="success">Review gate active</Badge>
                    </EmptyState>
                  </div>
                )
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
            <div className="space-y-3">
              {hasDurableAttention ? (
                <DurableReviewNotice
                  status={durableReviewStatusLabel}
                  runGoal={activeRun?.goal ?? null}
                  pendingApprovals={chatAttention.pendingApprovals}
                  pendingExecutions={chatAttention.pendingExecutions}
                  unknownCount={chatAttention.unknownCount}
                  onReview={() => setTab("workflow")}
                />
              ) : null}
              {project ? (
                <CommandPanel projectId={project.id} />
              ) : (
                <div className="flex min-h-[280px] items-center justify-center">
                  <EmptyState
                    icon={GitCompareArrows}
                    title="Open a project"
                    description="Select a project to review terminal commands."
                  />
                </div>
              )}
            </div>
          ) : tab === "workflow" ? (
            <DurableWorkflowPanel
              chatId={activeChatId}
              onResumed={(result) => void handleDurableResumed(result)}
            />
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
