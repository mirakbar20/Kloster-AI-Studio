import { useQueryClient } from "@tanstack/react-query";
import { useId, useMemo, useRef, useState } from "react";
import { ActionButton } from "@/components/durable/action-button";
import { continueHint } from "@/components/durable/continue-hint";
import { PanelMessage, PanelSection } from "@/components/durable/panel-section";
import {
  canRecoverRun,
  collectResumeBlockers,
  isTerminalDurableRunStatus,
} from "@/components/durable/workflow-state";
import { Button } from "@/components/ui/button";
import { getMessages, useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { labelFor } from "@/i18n/label";
import { cancelAgentRun, recoverAgentRun } from "@/services/durable-agent";
import { resumeDurableProjectAgent } from "@/services/durable-runner";
import type {
  DurableAgentRun,
  DurableCommandSummary,
  DurableOperationSummary,
} from "@/types/durable-agent";

export type DurableWorkflowResumeResult = Awaited<ReturnType<typeof resumeDurableProjectAgent>>;

interface ResumeSectionProps {
  run: DurableAgentRun;
  operations: DurableOperationSummary[];
  commands: DurableCommandSummary[];
  isLoading: boolean;
  queryError: string | null;
  onStart: () => void;
  onResult: (result: DurableWorkflowResumeResult) => void;
  onError: (message: string) => void;
}

export function ResumeSection({
  run,
  operations,
  commands,
  isLoading,
  queryError,
  onStart,
  onResult,
  onError,
}: ResumeSectionProps) {
  const { run: runText, workflow } = useT();
  const t = workflow.resume;
  const queryClient = useQueryClient();
  const reasonId = useId();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const blockers = useMemo(
    () => collectResumeBlockers(operations, commands),
    [operations, commands],
  );
  const disabled = busy || isLoading || Boolean(queryError) || blockers.length > 0;

  const resume = async () => {
    if (inFlight.current || disabled) {
      return;
    }

    inFlight.current = true;
    setBusy(true);
    onStart();

    try {
      onResult(await resumeDurableProjectAgent(run));
      await queryClient.invalidateQueries();
    } catch (failure) {
      onError(describeError(failure));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  let reason = continueHint(run, runText);

  if (isLoading) {
    reason = t.loading;
  } else if (queryError) {
    reason = t.unavailable;
  } else if (blockers.length > 0) {
    reason = t.settleFirst;
  }

  return (
    <PanelSection title={t.title}>
      <PanelMessage tone="error">{queryError}</PanelMessage>
      <div id={reasonId}>
        <p>{reason}</p>
        {!isLoading && !queryError && blockers.length > 0 ? (
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {blockers.map(({ kind, count }) => (
              <li key={kind}>{workflow.blockers[kind](count)}</li>
            ))}
          </ul>
        ) : null}
      </div>
      <Button
        variant="decision"
        size="sm"
        disabled={disabled}
        aria-describedby={reasonId}
        onClick={() => void resume()}
      >
        {busy ? t.running : runText.continue}
      </Button>
    </PanelSection>
  );
}

function stopNotice(status: DurableAgentRun["status"]): string {
  const { run } = getMessages();

  switch (status) {
    case "cancelled":
      return `${run.headline.cancelled}.`;
    case "completed":
      return run.alreadyCompleted;
    case "failed":
      return run.alreadyFailed;
    default:
      return run.stopUnconfirmed;
  }
}

export function RunControlsSection({ run }: { run: DurableAgentRun }) {
  const { run: runText, workflow } = useT();
  const t = workflow.controls;
  const queryClient = useQueryClient();
  const stopNoteId = useId();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const terminal = isTerminalDurableRunStatus(run.status);

  if (terminal && !notice && !error) {
    return null;
  }

  const act = async (progress: string, action: () => Promise<string>) => {
    if (inFlight.current) {
      return;
    }

    inFlight.current = true;
    setBusy(true);
    setError(null);
    setNotice(progress);

    try {
      setNotice(await action());
    } catch (failure) {
      setNotice(null);
      setError(describeError(failure));
    } finally {
      await queryClient.invalidateQueries().catch(() => undefined);
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <PanelSection title={t.title}>
      {terminal ? null : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              variant="secondary"
              size="sm"
              disabled={busy}
              aria-describedby={stopNoteId}
              onAct={() =>
                void act(runText.stopping, async () =>
                  stopNotice((await cancelAgentRun(run.id, run.runVersion)).status),
                )
              }
            >
              {runText.stopTask}
            </ActionButton>
            {canRecoverRun(run) ? (
              <ActionButton
                variant="secondary"
                size="sm"
                disabled={busy}
                onAct={() =>
                  void act(t.restoring, async () => {
                    const { status } = await recoverAgentRun(run.id, null);
                    const text = getMessages();
                    return text.workflow.controls.restored(labelFor(text.run.status, status));
                  })
                }
              >
                {t.restore}
              </ActionButton>
            ) : null}
          </div>
          <p id={stopNoteId} className="text-ink-subtle">
            {t.stopNote}
          </p>
        </>
      )}
      <PanelMessage tone="error">{error}</PanelMessage>
      <PanelMessage tone="notice">{notice}</PanelMessage>
    </PanelSection>
  );
}
