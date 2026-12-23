import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, Play, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/durable/action-button";
import {
  completionPresentation,
  DurableChatVerificationSummary,
} from "@/components/durable/durable-chat-verification-summary";
import { RunDecisions } from "@/components/durable/run-decisions";
import { RunDetails } from "@/components/durable/run-details";
import {
  collectResumeBlockers,
  commandBlockKind,
  formatErrorSummary,
  isTerminalDurableRunStatus,
  operationBlockKind,
} from "@/components/durable/workflow-state";
import { mergeDurableRunIntoCache } from "@/hooks/use-active-durable-run";
import { invalidateDurableWorkflow, useDurableRunWorkflow } from "@/hooks/use-durable-workflow";
import { cn } from "@/lib/utils";
import { cancelAgentRun } from "@/services/durable-agent";
import { limitExtension, reachedLimit, stoppedAtLimit } from "@/services/run-limits";
import { toErrorMessage } from "@/services/tauri";
import type {
  DurableAgentRun,
  DurableCommandSummary,
  DurableOperationSummary,
  DurableRunStatus,
  DurableRunTimeline,
} from "@/types/durable-agent";

export interface DurableRunActivityProps {
  run: DurableAgentRun | null;
  timeline?: DurableRunTimeline | null;
  isLoading?: boolean;
  /** Continues a paused run. The control is hidden while this is missing. */
  onContinue?: (run: DurableAgentRun) => void;
  continuing?: boolean;
  onOpenWorkflow?: () => void;
  onAfterCancel?: () => void;
}

interface Headline {
  text: string;
  mark: "working" | "decision" | "none";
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

function openWorkHeadline(
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
): Headline | null {
  const kinds = [...operations.map(operationBlockKind), ...commands.map(commandBlockKind)];

  if (kinds.includes("pending")) {
    return { text: "Waiting for your decision", mark: "decision" };
  }

  if (kinds.includes("running")) {
    return { text: "Carrying out what you approved", mark: "working" };
  }

  if (kinds.includes("notExecuted")) {
    return { text: "Approved, not carried out yet", mark: "decision" };
  }

  if (kinds.some((kind) => kind?.startsWith("unknown"))) {
    return { text: "An outcome is unknown and needs your check", mark: "decision" };
  }

  return null;
}

function runHeadline(
  run: DurableAgentRun,
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
  loading: boolean,
): Headline {
  switch (run.status) {
    case "created":
      return { text: "Starting", mark: "working" };
    case "planning":
      return { text: "Planning", mark: "working" };
    case "executing_model":
      return { text: "Waiting for the model", mark: "working" };
    case "executing_tools":
      return { text: "Using tools", mark: "working" };
    case "resuming":
      return { text: "Continuing", mark: "working" };
    default:
      break;
  }

  const openWork = openWorkHeadline(operations, commands);

  if (openWork) {
    return openWork;
  }

  switch (run.status) {
    case "awaiting_approval":
      return { text: "Waiting for your decision", mark: "decision" };
    case "awaiting_operation_results":
      return loading
        ? { text: "Paused", mark: "none" }
        : { text: "Everything is decided. Ready to continue", mark: "decision" };
    case "interrupted":
      return {
        text: stoppedAtLimit(run) ? "Stopped at its limit" : "Stopped before it finished",
        mark: "decision",
      };
    case "cancelled":
      return { text: "Run cancelled.", mark: "none" };
    case "failed":
      return { text: "Run failed.", mark: "none" };
    default:
      return { text: "Run completed", mark: "none" };
  }
}

function usageText(run: DurableAgentRun): string | null {
  if (run.stepsUsed === 0 && run.toolCallsUsed === 0) {
    return null;
  }

  const calls = `${run.toolCallsUsed} tool ${run.toolCallsUsed === 1 ? "call" : "calls"}`;
  const steps = `${run.stepsUsed} ${run.stepsUsed === 1 ? "step" : "steps"}`;
  return `${calls} in ${steps}`;
}

function continueHint(run: DurableAgentRun): string {
  const extension = limitExtension(run);

  if (extension) {
    return `The task used its ${reachedLimit(run)}. Continue allows up to ${extension.additionalSteps} more steps and ${extension.additionalToolCalls} more tool calls.`;
  }

  return run.status === "interrupted"
    ? "Kloster picks up from the last saved step. A lost model request is not repeated on its own."
    : "Kloster continues with the results above.";
}

function cancellationOutcomeNotice(status: DurableRunStatus): string | null {
  if (status === "cancelled") {
    return null;
  }

  if (isTerminalDurableRunStatus(status)) {
    return `Run is already ${status}.`;
  }

  return "Cancellation could not be confirmed. The run is still open.";
}

/** One run inside the conversation: what it is doing, what it needs from the user, how it ended. */
export function DurableRunActivity({
  run,
  timeline = null,
  isLoading = false,
  onContinue,
  continuing = false,
  onOpenWorkflow,
  onAfterCancel,
}: DurableRunActivityProps) {
  const queryClient = useQueryClient();
  const detailsId = useId();
  const [confirmedRun, setConfirmedRun] = useState<DurableAgentRun | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const propRun = selectRun(run, timeline);
  const sourceRunId = propRun?.id ?? null;
  const { operations: operationsQuery, commands: commandsQuery } = useDurableRunWorkflow(
    sourceRunId,
    propRun !== null && !isTerminalDurableRunStatus(propRun.status),
  );

  useEffect(() => {
    setConfirmedRun(null);
    setNotice(null);
    setActionError(null);
  }, [sourceRunId]);

  if (!propRun) {
    return null;
  }

  const displayRun =
    confirmedRun && confirmedRun.id === propRun.id && isNewerRun(confirmedRun, propRun)
      ? confirmedRun
      : propRun;
  const activeTimeline = timeline && timeline.run.id === displayRun.id ? timeline : null;
  const operations = operationsQuery.data ?? [];
  const commands = commandsQuery.data ?? [];
  const workLoading = operationsQuery.isPending || commandsQuery.isPending;
  const workError = operationsQuery.error ?? commandsQuery.error;
  const terminal = isTerminalDurableRunStatus(displayRun.status);
  const headline = runHeadline(displayRun, operations, commands, workLoading);
  const usage = usageText(displayRun);
  const latest = headline.mark === "working" ? activeTimeline?.activity.at(-1) : undefined;
  const errorText = stoppedAtLimit(displayRun)
    ? null
    : formatErrorSummary(displayRun.errorCode, displayRun.error);
  const completion = activeTimeline?.completion ?? null;
  const verification = activeTimeline?.verification ?? null;
  const completed = displayRun.status === "completed";
  const completionBadge = completed ? completionPresentation(completion, verification) : null;
  const canContinue =
    Boolean(onContinue) &&
    (displayRun.status === "awaiting_operation_results" || displayRun.status === "interrupted") &&
    !workLoading &&
    !workError &&
    collectResumeBlockers(operations, commands).length === 0;

  const handleCancel = async () => {
    if (inFlightRef.current || terminal) {
      return;
    }

    inFlightRef.current = true;
    setCancelling(true);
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
      setCancelling(false);
    }
  };

  return (
    <section
      aria-label="Agent run activity"
      aria-busy={isLoading ? true : undefined}
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {headline.mark === "working" ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-ink-subtle" aria-hidden="true" />
        ) : headline.mark === "decision" ? (
          <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
        ) : null}
        <p role="status" className="min-w-0 text-sm text-ink-muted">
          {completionBadge ? (
            <Badge variant={completionBadge.variant}>{completionBadge.label}</Badge>
          ) : (
            <span className={cn(headline.mark === "decision" && "text-foreground")}>
              {headline.text}
            </span>
          )}
        </p>
        {usage ? <span className="text-xs text-ink-subtle">{usage}</span> : null}

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={detailsOpen}
            aria-controls={detailsId}
            onClick={() => setDetailsOpen((open) => !open)}
          >
            Details
            <ChevronDown
              className={cn("size-3.5", detailsOpen && "rotate-180")}
              aria-hidden="true"
            />
          </Button>
          {terminal ? null : (
            <Button
              variant="ghost"
              size="sm"
              disabled={cancelling}
              aria-busy={cancelling ? true : undefined}
              onClick={() => void handleCancel()}
            >
              {cancelling ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <X className="size-3.5" aria-hidden="true" />
              )}
              Cancel run
            </Button>
          )}
        </div>
      </div>

      {latest ? (
        <p className="truncate font-mono text-xs text-ink-subtle">
          {latest.title}
          {latest.detail ? ` · ${latest.detail.replace(/\s+/g, " ").trim().slice(0, 160)}` : ""}
        </p>
      ) : null}

      {actionError ? (
        <p
          className="whitespace-pre-wrap break-words rounded-lg border border-danger/25 bg-danger/[0.05] px-3 py-2 text-xs leading-5 text-danger"
          role="alert"
        >
          {actionError}
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="text-xs leading-5 text-ink-muted">
          {notice}
        </p>
      ) : null}

      {errorText ? (
        <p
          role={displayRun.status === "failed" ? "alert" : undefined}
          className="whitespace-pre-wrap break-words rounded-lg border border-danger/25 bg-danger/[0.05] px-3 py-2 text-xs leading-5 text-danger"
        >
          {errorText}
        </p>
      ) : null}

      {workError ? (
        <p className="text-xs leading-5 text-danger" role="alert">
          {toErrorMessage(workError)}
        </p>
      ) : null}

      {detailsOpen ? (
        <RunDetails
          id={detailsId}
          run={displayRun}
          timeline={activeTimeline}
          onOpenWorkflow={onOpenWorkflow}
        />
      ) : null}

      <RunDecisions
        run={displayRun}
        operations={operations}
        commands={commands}
        onOpenWorkflow={onOpenWorkflow}
      />

      {canContinue ? (
        <div className="flex flex-wrap items-center gap-3">
          <ActionButton
            variant="decision"
            disabled={continuing || cancelling}
            onAct={() => onContinue?.(displayRun)}
          >
            {continuing ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Play aria-hidden="true" />
            )}
            Continue
          </ActionButton>
          <span className="text-xs leading-5 text-ink-subtle">{continueHint(displayRun)}</span>
        </div>
      ) : null}

      {completed ? (
        <DurableChatVerificationSummary
          completion={completion}
          verification={verification}
          timelineAvailable={Boolean(activeTimeline)}
          isLoading={isLoading}
          onReview={onOpenWorkflow}
        />
      ) : null}
    </section>
  );
}
