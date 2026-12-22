import type {
  DurableAgentRun,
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

function isIncomingAtLeastAsNew(
  incoming: VersionedSummary,
  existing: VersionedSummary,
): boolean {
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
