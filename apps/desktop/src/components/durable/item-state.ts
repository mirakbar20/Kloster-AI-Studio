import {
  commandBlockKind,
  isTerminalDurableRunStatus,
  operationBlockKind,
} from "@/components/durable/workflow-state";
import type { Messages } from "@/i18n";
import { describeRecordedError } from "@/i18n/errors";
import type { DurableCommandSummary, DurableOperationSummary } from "@/types/durable-agent";

/** Where a proposed change or command stands, in the words the user sees everywhere. */
export interface ItemState {
  label: string;
  tone: "decision" | "danger" | "warning" | "success" | "neutral";
}

export const TONE_CLASS: Record<ItemState["tone"], string> = {
  decision: "text-foreground",
  danger: "text-danger",
  warning: "text-warning",
  success: "text-success",
  neutral: "text-ink-subtle",
};

/** The host records these as errors, but they say only what the user decided. */
const DECIDED_BY_USER = new Set([
  "command_cancelled",
  "command_rejected",
  "operation_cancelled",
  "operation_rejected",
]);

/** What went wrong with a change or a command. An unknown result is explained where it is settled. */
export function recordedProblem({
  errorCode,
  errorMessage,
  executionState,
}: Pick<
  DurableCommandSummary | DurableOperationSummary,
  "errorCode" | "errorMessage" | "executionState"
>): string | null {
  return executionState === "unknown" || (errorCode && DECIDED_BY_USER.has(errorCode))
    ? null
    : describeRecordedError(errorCode, errorMessage);
}

/** An applied change of a finished task can be taken back once. */
export function canUndo(
  operation: Pick<DurableOperationSummary, "executionState" | "undoneAt">,
  runStatus: string,
): boolean {
  return (
    operation.executionState === "succeeded" &&
    !operation.undoneAt &&
    isTerminalDurableRunStatus(runStatus)
  );
}

export function fileState(operation: DurableOperationSummary, t: Messages["run"]): ItemState {
  switch (operationBlockKind(operation)) {
    case "pending":
      return { label: t.state.needsDecision, tone: "decision" };
    case "notExecuted":
      return { label: t.state.approvedNotApplied, tone: "decision" };
    case "running":
      return { label: t.state.applying, tone: "neutral" };
    case "unknown":
      return { label: t.state.outcomeUnknown, tone: "warning" };
    default:
      break;
  }

  if (operation.undoneAt) {
    return { label: t.state.undone, tone: "neutral" };
  }

  if (operation.executionState === "succeeded") {
    return { label: t.state.applied, tone: "success" };
  }

  if (operation.executionState === "failed") {
    return { label: t.state.failed, tone: "danger" };
  }

  return {
    label: operation.decisionState === "rejected" ? t.state.rejected : t.state.cancelled,
    tone: "neutral",
  };
}

export function commandState(command: DurableCommandSummary, t: Messages["run"]): ItemState {
  switch (commandBlockKind(command)) {
    case "pending":
      return { label: t.state.needsDecision, tone: "decision" };
    case "notExecuted":
      return { label: t.state.approvedNotRun, tone: "decision" };
    case "running":
      return { label: t.state.running, tone: "neutral" };
    case "unknownUnacknowledged":
    case "unknownVerificationRequired":
    case "unknownBlocked":
      return { label: t.state.outcomeUnknown, tone: "warning" };
    default:
      break;
  }

  const exit = typeof command.exitCode === "number" ? `, ${t.exitCode(command.exitCode)}` : "";

  switch (command.executionState) {
    case "succeeded":
      return { label: `${t.state.finished}${exit}`, tone: "success" };
    case "failed":
      return { label: `${t.state.failed}${exit}`, tone: "danger" };
    case "timed_out":
      return { label: t.state.timedOut, tone: "danger" };
    case "unknown":
      return { label: t.state.recordedByYou, tone: "neutral" };
    default:
      return {
        label: command.decisionState === "rejected" ? t.state.rejected : t.state.cancelled,
        tone: "neutral",
      };
  }
}
