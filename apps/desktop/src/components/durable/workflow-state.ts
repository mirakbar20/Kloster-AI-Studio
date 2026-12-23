import type { Messages } from "@/i18n";
import { formatCommandLine, toVisibleText } from "@/lib/command-display";
import type {
  DurableAgentRun,
  DurableAttentionSummary,
  DurableCommandSummary,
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

export interface ResumeBlocker {
  kind: keyof Messages["workflow"]["blockers"];
  count: number;
}

const OPERATION_BLOCKERS: Record<
  NonNullable<ReturnType<typeof operationBlockKind>>,
  ResumeBlocker["kind"]
> = {
  pending: "filesPending",
  notExecuted: "filesNotWritten",
  running: "filesRunning",
  unknown: "filesUnknown",
};

const COMMAND_BLOCKERS: Record<CommandBlockKind, ResumeBlocker["kind"]> = {
  pending: "commandsPending",
  notExecuted: "commandsNotRun",
  running: "commandsRunning",
  unknownUnacknowledged: "commandsUnseen",
  unknownVerificationRequired: "commandsUnrecorded",
  unknownBlocked: "commandsUnsettled",
};

/** What must be settled before a paused run may continue: files first, then commands. */
export function collectResumeBlockers(
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
): ResumeBlocker[] {
  const counts = new Map<ResumeBlocker["kind"], number>(
    [...Object.values(OPERATION_BLOCKERS), ...Object.values(COMMAND_BLOCKERS)].map((kind) => [
      kind,
      0,
    ]),
  );

  for (const operation of operations) {
    const kind = operationBlockKind(operation);

    if (kind) {
      const blocker = OPERATION_BLOCKERS[kind];
      counts.set(blocker, (counts.get(blocker) ?? 0) + 1);
    }
  }

  for (const command of commands) {
    const kind = commandBlockKind(command);

    if (kind) {
      const blocker = COMMAND_BLOCKERS[kind];
      counts.set(blocker, (counts.get(blocker) ?? 0) + 1);
    }
  }

  return [...counts].flatMap(([kind, count]) => (count > 0 ? [{ kind, count }] : []));
}

/** A run that lost its worker can be put back into a state from which it may continue. */
export function canRecoverRun(run: DurableAgentRun): boolean {
  if (
    isTerminalDurableRunStatus(run.status) ||
    run.status === "awaiting_approval" ||
    run.status === "awaiting_operation_results"
  ) {
    return false;
  }

  return run.status === "interrupted" || !run.leaseExpiresAt || run.leaseExpiresAt <= Date.now();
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
