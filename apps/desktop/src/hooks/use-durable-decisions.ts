import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { commandTexts } from "@/components/durable/mcp-call-review";
import { recordedProblem } from "@/components/durable/item-state";
import { normalized, RUNNING_EXECUTION_STATES } from "@/components/durable/workflow-state";
import {
  invalidateDurableWorkflow,
  type DurableWorkflowInvalidation,
} from "@/hooks/use-durable-workflow";
import { getMessages } from "@/i18n";
import { describeError, describeRecordedError } from "@/i18n/errors";
import { labelFor } from "@/i18n/label";
import {
  acknowledgeDurableCommandUnknown,
  approveDurableCommand,
  approveDurableOperation,
  cancelDurableCommand,
  cancelDurableOperation,
  executeDurableCommand,
  executeDurableOperation,
  reconcileUnknownFileOperation,
  rejectDurableCommand,
  rejectDurableOperation,
  undoDurableOperation,
  verifyDurableCommandUnknown,
} from "@/services/durable-agent";
import type {
  DurableAgentRun,
  DurableCommandDetail,
  DurableCommandSummary,
  DurableCommandVerificationOutcome,
  DurableOperationExecutionResult,
  DurableOperationSummary,
} from "@/types/durable-agent";

export type FileOperationAction =
  "approve" | "reject" | "execute" | "reconcile" | "cancel" | "undo";
export type CommandAction = "approve" | "reject" | "execute" | "cancel" | "acknowledge";

type RunScope = Pick<DurableAgentRun, "id" | "chatId" | "projectId">;
type DecisionTarget = { id: string; runVersion: number };
type CommandTarget = DecisionTarget & Pick<DurableCommandSummary, "mcp" | "page">;
export interface ActionOutcome {
  error?: string | null;
  notice?: string | null;
}

/** One native action at a time, with its result and refreshed workflow queries. */
function useNativeAction(run: RunScope) {
  const queryClient = useQueryClient();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reset = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  const start = async (
    target: DurableWorkflowInvalidation,
    action: () => Promise<ActionOutcome>,
  ): Promise<boolean> => {
    if (inFlight.current) {
      return false;
    }

    inFlight.current = true;
    setBusy(true);
    reset();

    try {
      const outcome = await action();
      setError(outcome.error ?? null);
      setNotice(outcome.notice ?? null);
      await invalidateDurableWorkflow(queryClient, {
        projectId: run.projectId,
        chatId: run.chatId,
        runId: run.id,
        ...target,
      });
      return !outcome.error;
    } catch (failure) {
      setError(describeError(failure));
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return { busy, error, notice, reset, start };
}

export function describeFileExecution(result: DurableOperationExecutionResult): ActionOutcome {
  const { notices } = getMessages().run;

  switch (result.outcome) {
    case "unknown":
      return { error: notices.fileUnknown };
    case "failed":
      return {
        error: describeRecordedError(result.errorCode, result.error) ?? notices.fileFailed,
      };
    default:
      return { notice: result.applied ? notices.fileApplied : notices.fileNotApplied };
  }
}

async function runFileOperationAction(
  action: FileOperationAction,
  { id, runVersion }: DecisionTarget,
): Promise<ActionOutcome> {
  switch (action) {
    case "approve":
      await approveDurableOperation(id, runVersion);
      return { notice: getMessages().run.notices.fileApproved };
    case "reject":
      await rejectDurableOperation(id, runVersion);
      return { notice: getMessages().run.notices.fileRejected };
    case "cancel": {
      const detail = await cancelDurableOperation(id, runVersion);
      return {
        notice:
          normalized(detail.summary.decisionState) === "cancelled"
            ? getMessages().run.notices.fileCancelled
            : getMessages().run.notices.stopRequested,
      };
    }
    case "execute":
      return describeFileExecution(await executeDurableOperation(id, runVersion));
    case "undo":
      await undoDurableOperation(id);
      return { notice: getMessages().run.notices.fileUndone };
    case "reconcile":
      return describeFileExecution(await reconcileUnknownFileOperation(id, runVersion));
  }
}

function describeCommandExecution(detail: DurableCommandDetail): ActionOutcome {
  const texts = commandTexts(getMessages(), detail.summary);
  const error = recordedProblem(detail.summary);

  if (error) {
    return { error };
  }

  switch (normalized(detail.summary.executionState)) {
    case "succeeded":
      return { notice: texts.done };
    case "failed":
      return { error: texts.failed };
    case "unknown":
      return { notice: texts.unknown };
    default:
      return { notice: texts.started };
  }
}

function describeCommandCancellation(detail: DurableCommandDetail): ActionOutcome {
  const { notices } = getMessages().run;
  const texts = commandTexts(getMessages(), detail.summary);
  const decisionState = normalized(detail.summary.decisionState);
  const executionState = normalized(detail.summary.executionState);

  if (executionState === "unknown") {
    return { error: notices.commandStopUnknown };
  }

  if (executionState === "cancelled") {
    return { notice: texts.cancelled };
  }

  if (decisionState === "cancelled" || executionState === "not_required") {
    return { notice: texts.notRun };
  }

  if (executionState !== null && RUNNING_EXECUTION_STATES.has(executionState)) {
    return { notice: texts.stillRunning };
  }

  const error = recordedProblem(detail.summary);
  return error ? { error } : { notice: notices.stopRequested };
}

async function runCommandAction(
  action: CommandAction,
  { id, runVersion, mcp, page }: CommandTarget,
): Promise<ActionOutcome> {
  const texts = commandTexts(getMessages(), { mcp, page });

  switch (action) {
    case "approve":
      await approveDurableCommand(id, runVersion);
      return { notice: texts.approved };
    case "reject":
      await rejectDurableCommand(id, runVersion);
      return { notice: texts.rejected };
    case "execute":
      return describeCommandExecution(await executeDurableCommand(id, runVersion));
    case "cancel":
      return describeCommandCancellation(await cancelDurableCommand(id, runVersion));
    case "acknowledge":
      await acknowledgeDurableCommandUnknown(id, runVersion);
      return { notice: getMessages().run.notices.commandAcknowledged };
  }
}

export function useFileOperationActions(run: RunScope) {
  const { start, ...state } = useNativeAction(run);

  return {
    ...state,
    perform: (action: FileOperationAction, operation: DecisionTarget) =>
      start({ operationId: operation.id }, () => runFileOperationAction(action, operation)),
    /** The newest change goes first, because a later one may build on an earlier one. */
    undoAll: (operations: DurableOperationSummary[]) =>
      start({}, async () => {
        const newestFirst = [...operations].sort(
          (left, right) => (right.finishedAt ?? 0) - (left.finishedAt ?? 0),
        );
        const problems: string[] = [];

        for (const operation of newestFirst) {
          try {
            await undoDurableOperation(operation.id);
          } catch (failure) {
            problems.push(`${operation.relativePath}: ${describeError(failure)}`);
          }
        }

        return problems.length > 0 ? { error: problems.join("\n") } : {};
      }),
  };
}

export function useCommandActions(run: RunScope) {
  const { start, ...state } = useNativeAction(run);

  return {
    ...state,
    perform: (action: CommandAction, command: CommandTarget) =>
      start({ commandId: command.id }, () => runCommandAction(action, command)),
    verify: (
      command: DecisionTarget,
      outcome: DurableCommandVerificationOutcome,
      note: string | null,
    ) =>
      start({ commandId: command.id }, async () => {
        const detail = await verifyDurableCommandUnknown(
          command.id,
          command.runVersion,
          outcome,
          note,
        );
        const recorded = normalized(detail.summary.verificationOutcome) ?? outcome;
        const { run, workflow } = getMessages();
        const label = labelFor(workflow.unknown.outcomes, recorded);

        return {
          notice:
            recorded === "completed" || recorded === "not_applied"
              ? run.notices.outcomeRecorded(label)
              : run.notices.outcomeBlocks(label),
        };
      }),
  };
}
