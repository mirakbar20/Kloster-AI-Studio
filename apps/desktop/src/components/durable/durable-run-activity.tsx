import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, ShieldAlert } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { LogoMark } from "@/components/brand/logo-mark";
import { ActionButton } from "@/components/durable/action-button";
import { DurableChatVerificationSummary } from "@/components/durable/durable-chat-verification-summary";
import { completionPresentation } from "@/components/durable/evidence";
import { continueHint } from "@/components/durable/continue-hint";
import { RunDecisions } from "@/components/durable/run-decisions";
import { RunDetails } from "@/components/durable/run-details";
import { runHeadline } from "@/components/durable/run-headline";
import { RunSteps } from "@/components/durable/run-steps";
import {
  collectResumeBlockers,
  isTerminalDurableRunStatus,
} from "@/components/durable/workflow-state";
import { Button } from "@/components/ui/button";
import { mergeDurableRunIntoCache } from "@/hooks/use-active-durable-run";
import { useAutoPilot } from "@/hooks/use-auto-pilot";
import { invalidateDurableWorkflow, useDurableRunWorkflow } from "@/hooks/use-durable-workflow";
import { useT, type Messages } from "@/i18n";
import { describeError, describeRecordedError } from "@/i18n/errors";
import { cn } from "@/lib/utils";
import { cancelAgentRun } from "@/services/durable-agent";
import { stoppedAtLimit } from "@/services/run-limits";
import type { DurableAgentRun, DurableRunStatus, DurableRunTimeline } from "@/types/durable-agent";

export interface DurableRunActivityProps {
  run: DurableAgentRun | null;
  timeline?: DurableRunTimeline | null;
  isLoading?: boolean;
  /** Continues a paused run. The control is hidden while this is missing. */
  onContinue?: (run: DurableAgentRun) => void;
  continuing?: boolean;
  /** Another task is at work, so this one cannot go on yet. */
  workingElsewhere?: boolean;
  onOpenWorkflow?: () => void;
  onAfterCancel?: () => void;
  /** Where to show the change or command under review when there is room beside the conversation. */
  reviewPane?: HTMLElement | null;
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

function progressText(run: DurableAgentRun, t: Messages["run"]): string | null {
  if (run.stepsUsed === 0) {
    return null;
  }

  const left = (run.loopLimits?.maxSteps ?? 0) - run.stepsUsed;
  const done = t.stepsDone(run.stepsUsed);
  return left > 0 && !isTerminalDurableRunStatus(run.status)
    ? `${done}, ${t.stepsLeft(left)}.`
    : `${done}.`;
}

function cancellationOutcomeNotice(status: DurableRunStatus, t: Messages["run"]): string | null {
  switch (status) {
    case "cancelled":
      return null;
    case "completed":
      return t.alreadyCompleted;
    case "failed":
      return t.alreadyFailed;
    default:
      return t.stopUnconfirmed;
  }
}

/** One run inside the conversation: what it is doing, what it needs from the user, how it ended. */
export function DurableRunActivity({
  run,
  timeline = null,
  isLoading = false,
  onContinue,
  continuing = false,
  workingElsewhere = false,
  onOpenWorkflow,
  onAfterCancel,
  reviewPane = null,
}: DurableRunActivityProps) {
  const { run: t, workflow, composer } = useT();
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

  const autoPilot = useAutoPilot({
    run: propRun,
    operations: operationsQuery.data ?? [],
    commands: commandsQuery.data ?? [],
    loading: operationsQuery.isPending || commandsQuery.isPending,
    workError: operationsQuery.error ?? commandsQuery.error,
    waiting: continuing || workingElsewhere,
    onContinue,
  });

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
  const progress = progressText(displayRun, t);
  const errorText = stoppedAtLimit(displayRun)
    ? null
    : describeRecordedError(displayRun.errorCode, displayRun.error);
  const completion = activeTimeline?.completion ?? null;
  const verification = activeTimeline?.verification ?? null;
  const completed = displayRun.status === "completed";
  const completionKind = completed ? completionPresentation(completion, verification).kind : null;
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
    setNotice(t.stopping);

    try {
      let updated: DurableAgentRun;

      try {
        updated = await cancelAgentRun(displayRun.id, displayRun.runVersion);
      } catch (failure) {
        setNotice(null);
        setActionError(describeError(failure));
        return;
      }

      setConfirmedRun(updated);
      setNotice(cancellationOutcomeNotice(updated.status, t));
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
    <section aria-label={t.progress} aria-busy={isLoading ? true : undefined} className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {headline.mark === "working" ? (
          <LogoMark className="size-6" mood="working" />
        ) : headline.mark === "decision" ? (
          <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
        ) : null}
        <p
          role="status"
          className={cn(
            "min-w-0 text-sm font-medium",
            headline.mark === "working" ? "text-ink-muted" : "text-foreground",
          )}
        >
          {completionKind ? workflow.completion[completionKind].label : t.headline[headline.text]}
        </p>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={detailsOpen}
          aria-controls={detailsId}
          className="ml-auto"
          onClick={() => setDetailsOpen((open) => !open)}
        >
          {t.details}
          <ChevronDown
            className={cn(
              "size-3.5 transition-transform duration-150",
              detailsOpen && "rotate-180",
            )}
            aria-hidden="true"
          />
        </Button>
      </div>

      {activeTimeline ? <RunSteps activity={activeTimeline.activity} /> : null}

      {autoPilot.active ? (
        <p
          role="status"
          className="flex items-start gap-1.5 text-[0.8125rem] leading-5 text-warning"
        >
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {autoPilot.busy ? composer.autoPilotBusy : composer.autoPilotStatus}
        </p>
      ) : null}

      {autoPilot.error ? (
        <p
          className="whitespace-pre-wrap break-words text-[0.8125rem] leading-5 text-danger"
          role="alert"
        >
          {composer.autoPilotStopped}: {autoPilot.error}
        </p>
      ) : null}

      {actionError ? (
        <p
          className="whitespace-pre-wrap break-words text-[0.8125rem] leading-5 text-danger"
          role="alert"
        >
          {actionError}
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="text-[0.8125rem] leading-5 text-ink-muted">
          {notice}
        </p>
      ) : null}

      {errorText ? (
        <p
          role={displayRun.status === "failed" ? "alert" : undefined}
          className="whitespace-pre-wrap break-words text-[0.8125rem] leading-5 text-danger"
        >
          {errorText}
        </p>
      ) : null}

      {workError ? (
        <p className="text-[0.8125rem] leading-5 text-danger" role="alert">
          {describeError(workError)}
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
        reviewPane={reviewPane}
      />

      {canContinue ? (
        <div className="flex flex-wrap items-center gap-3">
          <ActionButton
            variant="decision"
            disabled={continuing || cancelling}
            onAct={() => onContinue?.(displayRun)}
          >
            {continuing ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            {t.continue}
          </ActionButton>
          <p className="min-w-0 flex-1 basis-60 text-[0.8125rem] leading-5 text-ink-muted">
            {continueHint(displayRun, t)}
          </p>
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

      {progress || !terminal ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line pt-2">
          <p className="text-[0.8125rem] leading-5 text-ink-muted">{progress}</p>
          {terminal ? null : (
            <Button
              variant="ghost"
              size="sm"
              className="-mx-3"
              disabled={cancelling}
              aria-busy={cancelling ? true : undefined}
              onClick={() => void handleCancel()}
            >
              {cancelling ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
              {t.stopTask}
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}
