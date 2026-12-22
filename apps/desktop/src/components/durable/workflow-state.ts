import { formatCommandLine, toVisibleText } from "@/lib/command-display";
import type {
  DurableAgentRun,
  DurableAttentionSummary,
  DurableCommandSummary,
  DurableOperationExecutionResult,
  DurableOperationSummary,
  DurableRunTimeline,
} from "@/types/durable-agent";

type OperationExecutionState = DurableOperationSummary["executionState"];
type CommandExecutionState = DurableCommandSummary["executionState"];

const ACTIVE_OPERATION_EXECUTION_STATES = new Set<OperationExecutionState>([
  "claimed",
  "applying_or_starting",
  "running",
]);

const ACTIVE_COMMAND_EXECUTION_STATES = new Set<CommandExecutionState>([
  "claimed",
  "starting",
  "running",
]);

const BLOCKING_DURABLE_RUN_STATUSES = new Set<string>([
  "created",
  "planning",
  "executing_model",
  "executing_tools",
  "awaiting_approval",
  "awaiting_operation_results",
  "resuming",
  "interrupted",
]);

const TERMINAL_DURABLE_RUN_STATUSES = new Set<string>(["completed", "failed", "cancelled"]);

export function isBlockingDurableRunStatus(status: string): boolean {
  return BLOCKING_DURABLE_RUN_STATUSES.has(status);
}

export function isTerminalDurableRunStatus(status: string): boolean {
  return TERMINAL_DURABLE_RUN_STATUSES.has(status);
}

export function shouldPollDurableRunTimeline(timeline: DurableRunTimeline): boolean {
  if (!TERMINAL_DURABLE_RUN_STATUSES.has(timeline.run.status)) {
    return true;
  }

  const pending = timeline.pending;
  return (
    pending.pendingApprovals > 0 ||
    pending.pendingExecutions > 0 ||
    pending.unknownCount > 0 ||
    pending.interrupted
  );
}

export function isActiveOperationExecution(state: OperationExecutionState): boolean {
  return ACTIVE_OPERATION_EXECUTION_STATES.has(state);
}

export function isActiveCommandExecution(state: CommandExecutionState): boolean {
  return ACTIVE_COMMAND_EXECUTION_STATES.has(state);
}

export function hasActiveWorkflowRecords(
  operations: readonly DurableOperationSummary[],
  commands: readonly DurableCommandSummary[],
): boolean {
  if (operations.some((operation) => isActiveOperationExecution(operation.executionState))) {
    return true;
  }
  return commands.some((command) => isActiveCommandExecution(command.executionState));
}

interface VersionedSummary {
  id: string;
  runVersion: number;
  updatedAt: number;
}

function isIncomingAtLeastAsNew(incoming: VersionedSummary, existing: VersionedSummary): boolean {
  return (
    incoming.runVersion > existing.runVersion ||
    (incoming.runVersion === existing.runVersion && incoming.updatedAt >= existing.updatedAt)
  );
}

function mergeSummary<T extends VersionedSummary>(list: T[], incoming: T): T[] {
  const index = list.findIndex((item) => item.id === incoming.id);
  if (index === -1) {
    return [...list, incoming];
  }
  if (!isIncomingAtLeastAsNew(incoming, list[index])) {
    return list;
  }
  const next = [...list];
  next[index] = incoming;
  return next;
}

export function mergeOperationSummary(
  list: DurableOperationSummary[],
  incoming: DurableOperationSummary,
): DurableOperationSummary[] {
  return mergeSummary(list, incoming);
}

export function mergeCommandSummary(
  list: DurableCommandSummary[],
  incoming: DurableCommandSummary,
): DurableCommandSummary[] {
  return mergeSummary(list, incoming);
}

export function mergeDurableRunSummary(
  list: DurableAgentRun[],
  incoming: DurableAgentRun,
): DurableAgentRun[] {
  return mergeSummary(list, incoming);
}

export function workflowRefetchInterval(active: boolean, hasActive: boolean): 1_000 | false {
  return active || hasActive ? 1_000 : false;
}

export const RUNNING_EXECUTION_STATES = new Set<string>([
  "claimed",
  "applying_or_starting",
  "starting",
  "running",
]);

export function normalized(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Redacted one-line label for lists and history. Approval uses the exact command instead. */
export function commandDisplayText(command: DurableCommandSummary): string {
  const display = command.displayCommand?.trim();

  return display ? toVisibleText(display) : formatCommandLine(command.program, command.arguments);
}

export function formatErrorSummary(
  code: string | null | undefined,
  message: string | null | undefined,
): string | null {
  const messageText = normalized(message);
  const codeText = normalized(code);

  if (messageText && codeText) {
    return `${messageText} (${codeText})`;
  }

  return messageText ?? codeText;
}

export function countPhrase(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function operationBlockKind(
  operation: DurableOperationSummary,
): "pending" | "notExecuted" | "running" | "unknown" | null {
  const decision = normalized(operation.decisionState);
  const execution = normalized(operation.executionState);

  if (decision === "pending") {
    return "pending";
  }

  if (decision !== "approved") {
    return null;
  }

  if (execution === "not_started") {
    return "notExecuted";
  }

  if (execution !== null && RUNNING_EXECUTION_STATES.has(execution)) {
    return "running";
  }

  if (execution === "unknown") {
    return "unknown";
  }

  return null;
}

export type CommandBlockKind =
  | "pending"
  | "notExecuted"
  | "running"
  | "unknownUnacknowledged"
  | "unknownVerificationRequired"
  | "unknownBlocked";

export function commandBlockKind(command: DurableCommandSummary): CommandBlockKind | null {
  const decision = normalized(command.decisionState);
  const execution = normalized(command.executionState);

  if (decision === "pending") {
    return "pending";
  }

  if (decision !== "approved") {
    return null;
  }

  if (execution === "not_started") {
    return "notExecuted";
  }

  if (execution !== null && RUNNING_EXECUTION_STATES.has(execution)) {
    return "running";
  }

  if (execution === "unknown") {
    const acknowledged = command.acknowledgedAt !== null && command.acknowledgedAt !== undefined;

    if (!acknowledged) {
      return "unknownUnacknowledged";
    }

    const outcome = normalized(command.verificationOutcome);

    if (outcome === "partial" || outcome === "unresolved") {
      return "unknownBlocked";
    }

    if (outcome === "completed" || outcome === "not_applied") {
      return null;
    }

    return "unknownVerificationRequired";
  }

  return null;
}

export function collectResumeBlockers(
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
): string[] {
  const operationCounts = { pending: 0, notExecuted: 0, running: 0, unknown: 0 };

  for (const operation of operations) {
    const kind = operationBlockKind(operation);

    if (kind) {
      operationCounts[kind] += 1;
    }
  }

  const commandCounts: Record<CommandBlockKind, number> = {
    pending: 0,
    notExecuted: 0,
    running: 0,
    unknownUnacknowledged: 0,
    unknownVerificationRequired: 0,
    unknownBlocked: 0,
  };

  for (const command of commands) {
    const kind = commandBlockKind(command);

    if (kind) {
      commandCounts[kind] += 1;
    }
  }

  const blockers: string[] = [];

  if (operationCounts.pending > 0) {
    blockers.push(`${countPhrase(operationCounts.pending, "file operation")} awaiting approval`);
  }

  if (operationCounts.notExecuted > 0) {
    blockers.push(
      `${countPhrase(operationCounts.notExecuted, "approved file operation")} not executed`,
    );
  }

  if (operationCounts.running > 0) {
    blockers.push(`${countPhrase(operationCounts.running, "file operation")} still running`);
  }

  if (operationCounts.unknown > 0) {
    blockers.push(
      `${countPhrase(operationCounts.unknown, "file operation")} with unknown outcome (reconcile required)`,
    );
  }

  if (commandCounts.pending > 0) {
    blockers.push(`${countPhrase(commandCounts.pending, "command")} awaiting approval`);
  }

  if (commandCounts.notExecuted > 0) {
    blockers.push(`${countPhrase(commandCounts.notExecuted, "approved command")} not executed`);
  }

  if (commandCounts.running > 0) {
    blockers.push(`${countPhrase(commandCounts.running, "command")} still running`);
  }

  if (commandCounts.unknownUnacknowledged > 0) {
    blockers.push(
      `${countPhrase(commandCounts.unknownUnacknowledged, "unknown command outcome")} awaiting acknowledgment`,
    );
  }

  if (commandCounts.unknownVerificationRequired > 0) {
    blockers.push(
      `${countPhrase(commandCounts.unknownVerificationRequired, "unknown command outcome")} awaiting verification`,
    );
  }

  if (commandCounts.unknownBlocked > 0) {
    blockers.push(
      `${countPhrase(commandCounts.unknownBlocked, "command verification")} marked partial or unresolved`,
    );
  }

  return blockers;
}

export function describeFileExecutionResult(result: DurableOperationExecutionResult): {
  error: string | null;
  notice: string | null;
} {
  const errorSummary = formatErrorSummary(result.errorCode, result.error);

  if (result.outcome === "unknown") {
    return {
      error:
        errorSummary ??
        "Outcome unknown — the file may or may not have changed. Review and reconcile before retrying.",
      notice: null,
    };
  }

  if (result.outcome === "failed") {
    return {
      error: errorSummary ?? "The operation failed.",
      notice: null,
    };
  }

  if (result.applied) {
    return { error: null, notice: "Operation applied." };
  }

  return {
    error: null,
    notice: "Operation did not apply any file changes.",
  };
}

export function attentionNeedsDecision(row: DurableAttentionSummary): boolean {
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
