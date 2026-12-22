import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  describeFileExecutionResult,
  formatErrorSummary,
  normalized,
  RUNNING_EXECUTION_STATES,
} from "@/components/durable/workflow-state";
import {
  invalidateDurableWorkflow,
  type DurableWorkflowInvalidation,
} from "@/hooks/use-durable-workflow";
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
  verifyDurableCommandUnknown,
} from "@/services/durable-agent";
import { toErrorMessage } from "@/services/tauri";
import type {
  DurableAgentRun,
  DurableCommandDetail,
  DurableCommandVerificationOutcome,
} from "@/types/durable-agent";

export type FileOperationAction = "approve" | "reject" | "execute" | "reconcile" | "cancel";
export type CommandAction = "approve" | "reject" | "execute" | "cancel" | "acknowledge";

type RunScope = Pick<DurableAgentRun, "id" | "chatId" | "projectId">;
type DecisionTarget = { id: string; runVersion: number };
interface ActionOutcome {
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
      setError(toErrorMessage(failure));
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return { busy, error, notice, reset, start };
}

async function runFileOperationAction(
  action: FileOperationAction,
  { id, runVersion }: DecisionTarget,
): Promise<ActionOutcome> {
  switch (action) {
    case "approve":
      await approveDurableOperation(id, runVersion);
      return {
        notice: "Approved. The file has not been changed yet — execute the operation to apply it.",
      };
    case "reject":
      await rejectDurableOperation(id, runVersion);
      return { notice: "Rejected. The operation will not be applied." };
    case "cancel": {
      const detail = await cancelDurableOperation(id, runVersion);
      return {
        notice:
          normalized(detail.summary.decisionState) === "cancelled"
            ? "Operation cancelled. The file will not be changed."
            : "Cancellation requested.",
      };
    }
    case "execute":
      return describeFileExecutionResult(await executeDurableOperation(id, runVersion));
    case "reconcile":
      return describeFileExecutionResult(await reconcileUnknownFileOperation(id, runVersion));
  }
}

function commandError(detail: DurableCommandDetail): string | null {
  return formatErrorSummary(detail.summary.errorCode, detail.summary.errorMessage);
}

function describeCommandExecution(detail: DurableCommandDetail): ActionOutcome {
  const error = commandError(detail);

  if (error) {
    return { error };
  }

  switch (normalized(detail.summary.executionState)) {
    case "succeeded":
      return { notice: "Command completed." };
    case "failed":
      return { error: "The command failed." };
    case "unknown":
      return { notice: "Command execution outcome is unknown. Review the warning below." };
    default:
      return { notice: "Execution requested. The command may still be running." };
  }
}

function describeCommandCancellation(detail: DurableCommandDetail): ActionOutcome {
  const decisionState = normalized(detail.summary.decisionState);
  const executionState = normalized(detail.summary.executionState);

  if (executionState === "unknown") {
    return {
      error: "Cancellation requested, but the command outcome is unknown; verify it below.",
    };
  }

  if (
    decisionState === "cancelled" ||
    executionState === "cancelled" ||
    executionState === "not_required"
  ) {
    return { notice: "Command cancelled." };
  }

  if (executionState !== null && RUNNING_EXECUTION_STATES.has(executionState)) {
    return { notice: "Cancellation requested. The command is still running." };
  }

  const error = commandError(detail);
  return error ? { error } : { notice: "Cancellation requested." };
}

async function runCommandAction(
  action: CommandAction,
  { id, runVersion }: DecisionTarget,
): Promise<ActionOutcome> {
  switch (action) {
    case "approve":
      await approveDurableCommand(id, runVersion);
      return { notice: "Approved. The command has not been executed." };
    case "reject":
      await rejectDurableCommand(id, runVersion);
      return { notice: "Rejected. The command will not be executed." };
    case "execute":
      return describeCommandExecution(await executeDurableCommand(id, runVersion));
    case "cancel":
      return describeCommandCancellation(await cancelDurableCommand(id, runVersion));
    case "acknowledge": {
      const error = commandError(await acknowledgeDurableCommandUnknown(id, runVersion));
      return error
        ? { error }
        : { notice: "Unknown outcome acknowledged. Record verification to unblock the run." };
    }
  }
}

export function useFileOperationActions(run: RunScope) {
  const { start, ...state } = useNativeAction(run);

  return {
    ...state,
    perform: (action: FileOperationAction, operation: DecisionTarget) =>
      start({ operationId: operation.id }, () => runFileOperationAction(action, operation)),
  };
}

export function useCommandActions(run: RunScope) {
  const { start, ...state } = useNativeAction(run);

  return {
    ...state,
    perform: (action: CommandAction, command: DecisionTarget) =>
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
        const error = commandError(detail);

        if (error) {
          return { error };
        }

        const recorded = normalized(detail.summary.verificationOutcome) ?? outcome;

        return {
          notice:
            recorded === "completed" || recorded === "not_applied"
              ? `Verification recorded as ${recorded}. This is your attestation, not an observed exit code.`
              : `Verification recorded as ${recorded}. The run stays blocked until this is resolved.`,
        };
      }),
  };
}
