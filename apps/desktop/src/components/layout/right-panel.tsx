import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { DiffViewer } from "@/components/changes/diff-viewer";
import { CommandPanel } from "@/components/commands/command-panel";
import {
  DurableWorkflowPanel,
  type DurableWorkflowResumeResult,
} from "@/components/durable/durable-workflow-panel";
import { GitPanel } from "@/components/git/git-panel";
import { Button } from "@/components/ui/button";
import { EmptyNote } from "@/components/ui/empty-note";
import { FilePath } from "@/components/ui/file-path";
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
import { useSlidingMark } from "@/hooks/use-sliding-mark";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { labelFor } from "@/i18n/label";
import { cn } from "@/lib/utils";
import { DEFAULT_CONTEXT_EXCLUSIONS } from "@/lib/workspace-config";
import { appendMessage } from "@/services/messages";
import { useUIStore } from "@/stores/ui-store";
import type { DurableAgentRun, DurableAttentionSummary } from "@/types/durable-agent";
import type { RightPanelTab } from "@/types/workspace";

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

function activeRunNeedsAttention(run: DurableAgentRun | null): boolean {
  return (
    run !== null &&
    (run.status === "awaiting_approval" ||
      run.status === "awaiting_operation_results" ||
      run.status === "interrupted")
  );
}

type ReviewReason = "interrupted" | "approval" | "results" | "unknown" | "other";

function reviewReason(
  attention: DurableAttentionTotals,
  activeRun: DurableAgentRun | null,
): ReviewReason {
  if (attention.interrupted || activeRun?.status === "interrupted") {
    return "interrupted";
  }

  if (attention.pendingApprovals > 0 || activeRun?.status === "awaiting_approval") {
    return "approval";
  }

  if (attention.pendingExecutions > 0 || activeRun?.status === "awaiting_operation_results") {
    return "results";
  }

  return attention.unknownCount > 0 ? "unknown" : "other";
}

function ReviewNotice({
  reason,
  goal,
  attention,
  onOpen,
}: {
  reason: ReviewReason;
  goal: string | null;
  attention: DurableAttentionTotals;
  onOpen: () => void;
}) {
  const t = useT().panel.review;
  const counts = [
    attention.pendingApprovals > 0 ? t.approvals(attention.pendingApprovals) : null,
    attention.pendingExecutions > 0 ? t.operations(attention.pendingExecutions) : null,
    attention.unknownCount > 0 ? t.unknownCount(attention.unknownCount) : null,
  ].filter(Boolean);

  return (
    <section
      aria-label={t.label}
      className="space-y-2 rounded-lg border border-accent/30 px-3 py-2.5 text-[0.8125rem] leading-5 text-ink-muted"
    >
      <div>
        <p className="font-medium text-foreground">{t[reason]}</p>
        {goal ? (
          <p className="truncate" title={goal}>
            {goal}
          </p>
        ) : null}
        {counts.length > 0 ? <p>{counts.join(", ")}</p> : null}
      </div>
      <Button variant="secondary" size="sm" onClick={onOpen}>
        {t.open}
      </Button>
    </section>
  );
}

function ContextSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-4 first:border-t-0 first:pt-0">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      <div className="mt-1 text-[0.8125rem] leading-5 text-ink-muted">{children}</div>
    </section>
  );
}

const TABS: RightPanelTab[] = ["context", "changes", "commands", "workflow", "git"];

/** Details of the project and its tasks beside the main column. */
export function RightPanel() {
  const { common, composer, panel: t } = useT();
  const queryClient = useQueryClient();
  const open = useUIStore((state) => state.rightPanelOpen);
  const tab = useUIStore((state) => state.rightPanelTab);
  const tabGroup = useSlidingMark<HTMLDivElement>(tab);
  const setTab = useUIStore((state) => state.setRightPanelTab);
  const setOpen = useUIStore((state) => state.setRightPanelOpen);
  const setView = useUIStore((state) => state.setView);
  const activeChatId = useUIStore((state) => state.activeChatId);
  const mode = useUIStore((state) => state.composerMode);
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
      setChangeError(describeError(error));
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

  const badges: Partial<Record<RightPanelTab, { count: number; waiting: boolean }>> = {
    changes: { count: changesBadgeCount, waiting: chatAttention.pendingApprovals > 0 },
    commands: { count: commandsBadgeCount, waiting: true },
    workflow: { count: projectAttention.count, waiting: true },
  };
  const reviewNotice = hasDurableAttention ? (
    <ReviewNotice
      reason={reviewReason(chatAttention, activeRun)}
      goal={activeRun?.goal ?? null}
      attention={chatAttention}
      onOpen={() => setTab("workflow")}
    />
  ) : null;
  const openProject = (detail: string) => (
    <EmptyNote title={t.openProjectTitle} detail={detail}>
      <Button variant="secondary" size="sm" onClick={() => setView("projects")}>
        {t.openProjects}
      </Button>
    </EmptyNote>
  );
  const decide = (
    change: typeof applyChange | typeof rejectChange,
    changeId: string,
  ) => {
    setChangeError(null);
    change.mutate(changeId, {
      onSuccess: () => setSelectedChangeId(null),
      onError: (error) => setChangeError(describeError(error)),
    });
  };

  return (
    <>
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        onClick={() => setOpen(false)}
        className="fixed inset-x-0 bottom-0 top-14 z-30 animate-fade-in bg-black/50 md:top-0 xl:hidden"
      />
      <aside
        aria-label={t.label}
        className="flex h-full w-96 max-w-[calc(100vw-3rem)] shrink-0 animate-slide-in flex-col border-l border-line bg-surface max-xl:fixed max-xl:bottom-0 max-xl:right-0 max-xl:top-14 max-xl:z-40 max-xl:h-auto max-xl:shadow-panel md:max-xl:top-0"
      >
        <div className="flex h-14 shrink-0 items-center gap-1 border-b border-line pl-2.5 pr-2">
          <div
            ref={tabGroup}
            role="group"
            aria-label={t.tabsLabel}
            className="scrollbar-thin relative flex min-w-0 flex-1 items-center overflow-x-auto"
          >
            {TABS.map((name) => {
              const badge = badges[name];

              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={tab === name}
                  onClick={() => setTab(name)}
                  className={cn(
                    "relative inline-flex h-9 shrink-0 items-center gap-1 rounded-md px-1.5 text-[0.8125rem] transition-colors focus-visible:outline-offset-[-2px]",
                    tab === name
                      ? "font-medium text-foreground"
                      : "text-ink-muted hover:text-foreground",
                  )}
                >
                  {tab === name ? (
                    <span
                      data-mark
                      aria-hidden="true"
                      className="absolute inset-x-1.5 bottom-0.5 h-0.5 origin-top-left rounded-full bg-foreground"
                    />
                  ) : null}
                  {t.tabs[name]}
                  {badge && badge.count > 0 ? (
                    <span
                      key={badge.count}
                      className={cn(
                        "animate-pop text-xs tabular-nums",
                        badge.waiting ? "text-accent" : "text-ink-subtle",
                      )}
                    >
                      {badge.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label={common.close}
            title={common.close}
            onClick={() => setOpen(false)}
          >
            <X aria-hidden="true" />
          </Button>
        </div>

        <div key={tab} className="scrollbar-thin flex-1 animate-fade-in overflow-y-auto p-4">
          {tab === "context" ? (
            <div className="space-y-4">
              <ContextSection title={project ? project.name : t.noProject}>
                {project ? (
                  <p className="break-all font-mono text-xs leading-5">{project.rootPath}</p>
                ) : null}
                <p>{project ? t.accessNote : t.noProjectDetail}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                  onClick={() => setView("projects")}
                >
                  {project ? t.browseFiles : t.openProjects}
                </Button>
              </ContextSection>
              <ContextSection title={t.mode}>
                <p className="text-foreground">{composer.modes[mode].name}</p>
                <p>{composer.modes[mode].line}</p>
              </ContextSection>
              <ContextSection title={t.excluded}>
                <p>{t.excludedDetail}</p>
                <ul className="mt-2 font-mono text-xs leading-5 text-ink-subtle">
                  {DEFAULT_CONTEXT_EXCLUSIONS.map((pattern) => (
                    <li key={pattern}>{pattern}</li>
                  ))}
                </ul>
              </ContextSection>
            </div>
          ) : null}

          {tab === "changes" ? (
            <div className="space-y-4">
              {reviewNotice}
              {!project ? (
                openProject(t.openForChanges)
              ) : stagedChanges.isPending ? (
                <p className="text-[0.8125rem] text-ink-subtle">{t.loadingChanges}</p>
              ) : stagedChanges.isError ? (
                <p className="text-[0.8125rem] leading-5 text-danger" role="alert">
                  {describeError(stagedChanges.error)}
                </p>
              ) : changes.length === 0 ? (
                hasDurableAttention ? null : (
                  <EmptyNote title={t.noChanges} detail={t.noChangesDetail} />
                )
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[0.8125rem] text-ink-muted">
                      {t.pendingChanges(changes.length)}
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleAcceptAll()}
                      disabled={changeBusy}
                    >
                      {t.acceptAll}
                    </Button>
                  </div>
                  <div
                    role="group"
                    aria-label={t.changeList}
                    className="divide-y divide-line overflow-hidden rounded-lg border border-line"
                  >
                    {changes.map((change) => (
                      <button
                        key={change.id}
                        type="button"
                        aria-pressed={change.id === selectedChangeId}
                        onClick={() => {
                          setSelectedChangeId(change.id);
                          setChangeError(null);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors focus-visible:outline-offset-[-2px]",
                          change.id === selectedChangeId
                            ? "bg-white/[0.06]"
                            : "hover:bg-white/[0.03]",
                        )}
                      >
                        <FilePath
                          path={change.relativePath}
                          className="min-w-0 font-mono text-xs text-foreground"
                        />
                        <span className="shrink-0 text-xs text-ink-subtle">
                          {labelFor(t.diff.badges, change.changeKind)}
                        </span>
                      </button>
                    ))}
                  </div>
                  {changeError ? (
                    <p className="text-[0.8125rem] leading-5 text-danger" role="alert">
                      {changeError}
                    </p>
                  ) : null}
                  {selectedChange.isPending ? (
                    <p className="text-[0.8125rem] text-ink-subtle">{t.loadingChanges}</p>
                  ) : null}
                  {selectedChange.isError ? (
                    <p className="text-[0.8125rem] leading-5 text-danger" role="alert">
                      {describeError(selectedChange.error)}
                    </p>
                  ) : null}
                  {selectedChange.data && selectedChangeId ? (
                    <DiffViewer
                      detail={selectedChange.data}
                      busy={changeBusy}
                      error={changeError}
                      onAccept={() => decide(applyChange, selectedChangeId)}
                      onReject={() => decide(rejectChange, selectedChangeId)}
                    />
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {tab === "commands" ? (
            <div className="space-y-4">
              {reviewNotice}
              {project ? <CommandPanel projectId={project.id} /> : openProject(t.openForCommands)}
            </div>
          ) : null}

          {tab === "workflow" ? (
            <DurableWorkflowPanel
              chatId={activeChatId}
              onResumed={(result) => void handleDurableResumed(result)}
            />
          ) : null}

          {tab === "git" ? (
            project ? (
              <GitPanel projectId={project.id} />
            ) : (
              openProject(t.openForGit)
            )
          ) : null}
        </div>
      </aside>
    </>
  );
}
