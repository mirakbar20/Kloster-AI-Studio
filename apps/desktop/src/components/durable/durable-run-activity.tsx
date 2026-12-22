import { useQueryClient } from "@tanstack/react-query";
import { Activity, Bot, ListChecks, Loader2, RotateCcw, Square } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  completionPresentation,
  DurableChatVerificationSummary,
} from "@/components/durable/durable-chat-verification-summary";
import { mergeDurableRunIntoCache } from "@/hooks/use-active-durable-run";
import { invalidateDurableWorkflow } from "@/hooks/use-durable-workflow";
import { cn } from "@/lib/utils";
import { cancelAgentRun } from "@/services/durable-agent";
import { toErrorMessage } from "@/services/tauri";
import type {
  DurableAgentRun,
  DurableLoopLimits,
  DurableRunStatus,
  DurableRunTimeline,
  PlanRevision,
  TimelineItem,
} from "@/types/durable-agent";

export interface DurableRunActivityProps {
  run: DurableAgentRun | null;
  timeline?: DurableRunTimeline | null;
  pendingApprovals?: number;
  pendingExecutions?: number;
  unknownCount?: number;
  interrupted?: boolean;
  isLoading?: boolean;
  onOpenWorkflow?: () => void;
  onAfterCancel?: () => void;
}

const TERMINAL_STATUSES = new Set<DurableRunStatus>(["completed", "failed", "cancelled"]);
const PAUSED_STATUSES = new Set<DurableRunStatus>([
  "awaiting_approval",
  "awaiting_operation_results",
]);
const MAX_ACTIVITY_ITEMS = 100;
const MAX_DETAIL_CHARS = 280;

type BadgeVariant = "neutral" | "accent" | "success" | "warning" | "danger";

type FeedbackTone = "info" | "warning" | "error";

interface Feedback {
  tone: FeedbackTone;
  message: string;
}

function statusLabel(status: DurableRunStatus): string {
  switch (status) {
    case "created":
      return "Queued";
    case "planning":
      return "Planning";
    case "executing_model":
      return "Executing model";
    case "executing_tools":
      return "Executing tools";
    case "awaiting_approval":
      return "Awaiting approval";
    case "awaiting_operation_results":
      return "Awaiting operation results";
    case "resuming":
      return "Resuming";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    case "interrupted":
      return "Interrupted";
  }
}

function statusVariant(status: DurableRunStatus): BadgeVariant {
  if (status === "completed") {
    return "success";
  }

  if (status === "failed") {
    return "danger";
  }

  if (PAUSED_STATUSES.has(status) || status === "resuming" || status === "interrupted") {
    return "warning";
  }

  if (status === "cancelled") {
    return "neutral";
  }

  return "accent";
}

function activityStatusVariant(status: TimelineItem["status"]): BadgeVariant {
  switch (status) {
    case "ok":
      return "success";
    case "warning":
    case "pending":
      return "warning";
    case "error":
      return "danger";
    default:
      return "neutral";
  }
}

function isNewerRun(candidate: DurableAgentRun, current: DurableAgentRun): boolean {
  return (
    candidate.runVersion > current.runVersion ||
    (candidate.runVersion === current.runVersion && candidate.updatedAt >= current.updatedAt)
  );
}

function selectRun(
  run: DurableAgentRun | null,
  timeline: DurableRunTimeline | null | undefined,
): DurableAgentRun | null {
  if (!run) {
    return timeline?.run ?? null;
  }

  if (timeline?.run && timeline.run.id === run.id && isNewerRun(timeline.run, run)) {
    return timeline.run;
  }

  return run;
}

function planStepsFromUnknown(plan: unknown): string[] {
  if (!Array.isArray(plan)) {
    return [];
  }

  return plan.filter((step): step is string => typeof step === "string" && step.trim().length > 0);
}

function selectRecordedPlan(
  timeline: DurableRunTimeline | null,
  run: DurableAgentRun,
): { steps: string[]; revision: PlanRevision | null } {
  const revisions = timeline?.planRevisions ?? [];
  const latest = revisions.reduce<PlanRevision | null>(
    (current, revision) => (!current || revision.seq >= current.seq ? revision : current),
    null,
  );
  const latestSteps = latest?.steps.filter((step) => step.trim().length > 0) ?? [];

  if (latest && latestSteps.length > 0) {
    return { steps: latestSteps, revision: latest };
  }

  const timelinePlan = (timeline?.plan ?? []).filter((step) => step.trim().length > 0);

  if (timelinePlan.length > 0) {
    return { steps: timelinePlan, revision: null };
  }

  return { steps: planStepsFromUnknown(run.plan), revision: null };
}

function boundDetail(detail: string | null): string | null {
  if (!detail) {
    return null;
  }

  const compact = detail.replace(/\s+/g, " ").trim();

  if (!compact) {
    return null;
  }

  return compact.length > MAX_DETAIL_CHARS ? `${compact.slice(0, MAX_DETAIL_CHARS)}…` : compact;
}

function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

function formatItemTime(timestamp: number): string {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function safeIsoTimestamp(timestamp: number): string | undefined {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function cancellationOutcomeNotice(status: DurableRunStatus): string {
  if (status === "cancelled") {
    return "Run cancelled.";
  }

  if (status === "completed" || status === "failed") {
    return `Run is already ${status}.`;
  }

  if (PAUSED_STATUSES.has(status)) {
    return `Cancellation could not be confirmed — run is paused (${status}).`;
  }

  return `Cancellation could not be confirmed — run is still ${status}.`;
}

function errorSummary(run: DurableAgentRun): string | null {
  const message = run.error?.trim() || null;
  const code = run.errorCode?.trim() || null;

  if (message && code) {
    return `${message} (${code})`;
  }

  return message ?? code;
}

function statusNotice(run: DurableAgentRun, errorText: string | null): Feedback | null {
  switch (run.status) {
    case "cancelled":
      return { tone: "info", message: "Run cancelled." };
    case "failed":
      return {
        tone: "error",
        message: errorText ? `Run failed: ${errorText}` : "Run failed.",
      };
    case "interrupted":
      return {
        tone: "warning",
        message: "Run interrupted — explicit resume may be available.",
      };
    case "awaiting_approval":
      return {
        tone: "warning",
        message: "Paused — waiting for approval before continuing.",
      };
    case "awaiting_operation_results":
      return {
        tone: "warning",
        message: "Paused — awaiting operation results before continuing.",
      };
    default:
      return null;
  }
}

function workflowActionLabel(
  run: DurableAgentRun,
  pendingApprovals: number,
  pendingExecutions: number,
  unknownCount: number,
): string | null {
  if (run.status === "awaiting_approval") {
    return "Review approvals";
  }

  if (run.status === "awaiting_operation_results") {
    return "Review operation results";
  }

  if (run.status === "interrupted") {
    return "Resume in Agent panel";
  }

  if (pendingApprovals + pendingExecutions + unknownCount > 0) {
    return "Review workflow";
  }

  return null;
}

function budgetValues(
  run: DurableAgentRun,
  limits: DurableLoopLimits | null,
): { steps: string; toolCalls: string; context: string } {
  const maxSteps = limits?.maxSteps;
  const maxToolCalls = limits?.maxToolCalls;
  const maxContextChars = limits?.maxContextChars;

  return {
    steps:
      typeof maxSteps === "number"
        ? `${formatNumber(run.stepsUsed)} / ${formatNumber(maxSteps)}`
        : formatNumber(run.stepsUsed),
    toolCalls:
      typeof maxToolCalls === "number"
        ? `${formatNumber(run.toolCallsUsed)} / ${formatNumber(maxToolCalls)}`
        : formatNumber(run.toolCallsUsed),
    context:
      typeof maxContextChars === "number"
        ? `${formatNumber(maxContextChars)} chars`
        : "Not reported",
  };
}

export function DurableRunActivity({
  run,
  timeline = null,
  pendingApprovals: pendingApprovalsProp,
  pendingExecutions: pendingExecutionsProp,
  unknownCount: unknownCountProp,
  interrupted: interruptedProp,
  isLoading = false,
  onOpenWorkflow,
  onAfterCancel,
}: DurableRunActivityProps) {
  const queryClient = useQueryClient();
  const headingId = useId();
  const planHeadingId = useId();
  const activityHeadingId = useId();
  const [confirmedRun, setConfirmedRun] = useState<DurableAgentRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const propRun = selectRun(run, timeline);
  const sourceRunId = propRun?.id ?? null;

  useEffect(() => {
    setConfirmedRun(null);
    setNotice(null);
    setActionError(null);
  }, [sourceRunId]);

  if (!propRun) {
    return null;
  }

  const confirmed =
    confirmedRun && confirmedRun.id === propRun.id && isNewerRun(confirmedRun, propRun)
      ? confirmedRun
      : null;
  const displayRun = confirmed ?? propRun;
  const activeTimeline = timeline && timeline.run.id === displayRun.id ? timeline : null;
  const pendingApprovals = Math.max(
    pendingApprovalsProp ?? 0,
    activeTimeline?.pending.pendingApprovals ?? 0,
  );
  const pendingExecutions = Math.max(
    pendingExecutionsProp ?? 0,
    activeTimeline?.pending.pendingExecutions ?? 0,
  );
  const unknownCount = Math.max(unknownCountProp ?? 0, activeTimeline?.pending.unknownCount ?? 0);
  const interrupted =
    Boolean(interruptedProp) ||
    Boolean(activeTimeline?.pending.interrupted) ||
    displayRun.status === "interrupted";
  const limits = activeTimeline?.limits ?? displayRun.loopLimits;
  const budgets = budgetValues(displayRun, limits);
  const { steps: planSteps, revision: planRevision } = selectRecordedPlan(
    activeTimeline,
    displayRun,
  );
  const activity = (activeTimeline?.activity ?? []).slice(-MAX_ACTIVITY_ITEMS);
  const completion = activeTimeline?.completion ?? null;
  const verification = activeTimeline?.verification ?? null;
  const completionBadge =
    displayRun.status === "completed"
      ? completionPresentation(completion, verification)
      : null;
  const reportedSummary =
    (typeof completion?.reportedSummary === "string" && completion.reportedSummary.trim()) ||
    (displayRun.summary ?? "").trim() ||
    null;
  const verificationReceiptCount = Array.isArray(verification?.receipts)
    ? verification.receipts.length
    : 0;
  const hasVerificationActivity = Boolean(
    completion ||
      verification?.currentReceipt ||
      verificationReceiptCount > 0 ||
      (typeof verification?.status === "string" && verification.status !== "none") ||
      (verification?.staleReasons?.length ?? 0) > 0,
  );
  const showVerificationSummary =
    displayRun.status === "completed" || hasVerificationActivity;
  const errorText = errorSummary(displayRun);
  const baseNotice = statusNotice(displayRun, errorText);
  const feedback: Feedback | null = notice
    ? {
        tone: displayRun.status === "failed" ? "error" : (baseNotice?.tone ?? "info"),
        message: notice,
      }
    : baseNotice;
  const canCancel = !TERMINAL_STATUSES.has(displayRun.status);
  const workflowLabel = workflowActionLabel(
    displayRun,
    pendingApprovals,
    pendingExecutions,
    unknownCount,
  );
  const blockers: string[] = [];

  if (pendingApprovals > 0) {
    blockers.push(
      `${pendingApprovals} pending approval${pendingApprovals === 1 ? "" : "s"} awaiting review`,
    );
  }

  if (pendingExecutions > 0) {
    blockers.push(
      `${pendingExecutions} pending execution${pendingExecutions === 1 ? "" : "s"} awaiting result`,
    );
  }

  if (unknownCount > 0) {
    blockers.push(`${unknownCount} unknown outcome${unknownCount === 1 ? "" : "s"} needing review`);
  }

  if (interrupted) {
    blockers.push("Interrupted — review the Agent panel to resume.");
  }

  const handleCancel = async () => {
    if (inFlightRef.current || busy || TERMINAL_STATUSES.has(displayRun.status)) {
      return;
    }

    inFlightRef.current = true;
    setBusy(true);
    setActionError(null);
    setNotice("Cancellation requested…");

    try {
      let updated: DurableAgentRun;

      try {
        updated = await cancelAgentRun(displayRun.id, displayRun.runVersion);
      } catch (failure) {
        setNotice(null);
        setActionError(toErrorMessage(failure));
        return;
      }

      setConfirmedRun(updated);
      setNotice(cancellationOutcomeNotice(updated.status));
      onAfterCancel?.();
      await mergeDurableRunIntoCache(queryClient, updated).catch(() => undefined);
      await invalidateDurableWorkflow(queryClient, {
        projectId: updated.projectId,
        chatId: updated.chatId,
        runId: updated.id,
      }).catch(() => undefined);
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  const recoveryCta = workflowLabel && onOpenWorkflow ? workflowLabel : null;
  const errorShownInFeedback = Boolean(
    errorText && feedback && feedback.message === `Run failed: ${errorText}`,
  );

  return (
    <section
      aria-label="Agent run activity"
      aria-busy={isLoading ? true : undefined}
      className="border-b border-line bg-white/[0.015]"
    >
      <div className="scrollbar-thin max-h-[320px] space-y-3 overflow-y-auto px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2
              id={headingId}
              className="flex items-center gap-1.5 text-xs font-medium text-foreground"
            >
              <Bot className="size-3.5 text-accent" aria-hidden="true" />
              Agent run
            </h2>
            <p className="mt-1 break-words text-xs leading-5 text-ink-muted">{displayRun.goal}</p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-2xs text-ink-subtle">
              <span>Status: {statusLabel(displayRun.status)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{displayRun.status}</span>
              <span aria-hidden="true">·</span>
              <span>{displayRun.mode} mode</span>
              <span aria-hidden="true">·</span>
              <span>v{displayRun.runVersion}</span>
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            <Badge
              variant={completionBadge ? completionBadge.variant : statusVariant(displayRun.status)}
            >
              {completionBadge ? completionBadge.label : statusLabel(displayRun.status)}
            </Badge>
            {recoveryCta ? (
              <Button variant="secondary" size="sm" onClick={onOpenWorkflow}>
                {displayRun.status === "interrupted" ? (
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                ) : (
                  <ListChecks className="size-3.5" aria-hidden="true" />
                )}
                {recoveryCta}
              </Button>
            ) : null}
            {canCancel ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                aria-busy={busy ? true : undefined}
                onClick={() => void handleCancel()}
              >
                {busy ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Square className="size-3.5" aria-hidden="true" />
                )}
                Cancel run
              </Button>
            ) : null}
          </div>
        </div>

        {actionError ? (
          <p
            className="whitespace-pre-wrap break-words rounded-md border border-danger/25 bg-danger/[0.05] px-2.5 py-1.5 text-2xs leading-4 text-danger"
            role="alert"
          >
            {actionError}
          </p>
        ) : null}

        {feedback ? (
          <p
            role={feedback.tone === "error" ? "alert" : "status"}
            className={cn(
              "whitespace-pre-wrap break-words rounded-md border px-2.5 py-1.5 text-2xs leading-4",
              feedback.tone === "error"
                ? "border-danger/25 bg-danger/[0.05] text-danger"
                : feedback.tone === "warning"
                  ? "border-warning/25 bg-warning/[0.05] text-warning"
                  : "border-line bg-white/[0.02] text-ink-muted",
            )}
          >
            {feedback.message}
          </p>
        ) : null}

        {errorText && !errorShownInFeedback ? (
          <p
            aria-label="Run error"
            className="whitespace-pre-wrap break-words rounded-md border border-danger/25 bg-danger/[0.05] px-2.5 py-1.5 text-2xs leading-4 text-danger"
          >
            {errorText}
          </p>
        ) : null}

        <dl aria-label="Pending review counts" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-md border border-line bg-white/[0.02] px-2.5 py-1.5">
            <dt className="text-2xs text-ink-subtle">Pending approvals</dt>
            <dd className="font-mono text-xs text-foreground">{pendingApprovals}</dd>
          </div>
          <div className="rounded-md border border-line bg-white/[0.02] px-2.5 py-1.5">
            <dt className="text-2xs text-ink-subtle">Pending executions</dt>
            <dd className="font-mono text-xs text-foreground">{pendingExecutions}</dd>
          </div>
          <div className="rounded-md border border-line bg-white/[0.02] px-2.5 py-1.5">
            <dt className="text-2xs text-ink-subtle">Unknown outcomes</dt>
            <dd className="font-mono text-xs text-foreground">{unknownCount}</dd>
          </div>
          <div className="rounded-md border border-line bg-white/[0.02] px-2.5 py-1.5">
            <dt className="text-2xs text-ink-subtle">Interrupted</dt>
            <dd className="font-mono text-xs text-foreground">{interrupted ? "Yes" : "No"}</dd>
          </div>
        </dl>

        {blockers.length > 0 ? (
          <ul
            aria-label="Pending blockers"
            className="space-y-0.5 rounded-md border border-warning/25 bg-warning/[0.04] px-2.5 py-1.5 text-2xs leading-4 text-warning"
          >
            {blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        ) : null}

        <dl aria-label="Run budgets" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-md border border-line bg-white/[0.02] px-2.5 py-1.5">
            <dt className="text-2xs text-ink-subtle">Steps</dt>
            <dd className="font-mono text-xs text-foreground">{budgets.steps}</dd>
          </div>
          <div className="rounded-md border border-line bg-white/[0.02] px-2.5 py-1.5">
            <dt className="text-2xs text-ink-subtle">Tool calls</dt>
            <dd className="font-mono text-xs text-foreground">{budgets.toolCalls}</dd>
          </div>
          <div className="rounded-md border border-line bg-white/[0.02] px-2.5 py-1.5">
            <dt className="text-2xs text-ink-subtle">Context budget</dt>
            <dd className="font-mono text-xs text-foreground">{budgets.context}</dd>
          </div>
        </dl>

        {showVerificationSummary ? (
          <DurableChatVerificationSummary
            completion={completion}
            verification={verification}
            timelineAvailable={Boolean(activeTimeline)}
            isLoading={isLoading}
            onReview={onOpenWorkflow}
          />
        ) : null}

        {planSteps.length > 0 ? (
          <section aria-labelledby={planHeadingId}>
            <h3
              id={planHeadingId}
              className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle"
            >
              <ListChecks className="size-3.5" aria-hidden="true" />
              Recorded plan (informational)
            </h3>
            <p className="mt-1 text-2xs leading-4 text-ink-subtle">
              Recorded for context only. It does not track per-step completion.
              {planRevision ? ` Plan revision ${planRevision.seq}.` : ""}
            </p>
            <ol aria-label="Recorded plan steps" className="mt-1.5 space-y-1">
              {planSteps.map((step, index) => (
                <li
                  key={`${index}-${step}`}
                  className="flex items-start gap-2 rounded-md border border-line/70 bg-white/[0.02] px-2.5 py-1.5"
                >
                  <span className="font-mono text-2xs text-ink-subtle">{index + 1}.</span>
                  <span className="min-w-0 flex-1 break-words text-2xs leading-4 text-ink-muted">
                    {step}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {activity.length > 0 ? (
          <section aria-labelledby={activityHeadingId}>
            <div className="flex items-center justify-between gap-2">
              <h3
                id={activityHeadingId}
                className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle"
              >
                <Activity className="size-3.5" aria-hidden="true" />
                Activity
              </h3>
              <span className="text-2xs text-ink-subtle">
                {activity.length} {activity.length === 1 ? "item" : "items"}
              </span>
            </div>
            <div className="scrollbar-thin mt-1.5 max-h-56 overflow-y-auto rounded-md border border-line/70">
              <ol aria-label="Run activity" className="divide-y divide-line/60">
                {activity.map((item) => {
                  const detail = boundDetail(item.detail);

                  return (
                    <li key={item.id} className="flex items-start gap-2 px-2.5 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="break-words text-2xs font-medium text-foreground">
                            {item.title}
                          </span>
                          <Badge variant={activityStatusVariant(item.status)}>{item.status}</Badge>
                          <span className="text-2xs text-ink-subtle">
                            {item.kind.replace(/_/g, " ")}
                          </span>
                        </div>
                        {detail ? (
                          <p className="mt-0.5 line-clamp-3 break-words text-2xs leading-4 text-ink-subtle">
                            {detail}
                          </p>
                        ) : null}
                      </div>
                      <time
                        className="shrink-0 text-2xs text-ink-subtle"
                        dateTime={safeIsoTimestamp(item.timestamp)}
                      >
                        {formatItemTime(item.timestamp)}
                      </time>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        ) : null}

        {reportedSummary || displayRun.status === "completed" ? (
          <section aria-label="Model-reported summary">
            <h3 className="text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle">
              Model-reported summary
            </h3>
            <p className="mt-1 text-2xs leading-4 text-ink-subtle">
              Reported by the model — not verified by evidence.
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words text-2xs leading-4 text-ink-muted">
              {reportedSummary ?? "No model-reported summary recorded."}
            </p>
          </section>
        ) : null}
      </div>
    </section>
  );
}
