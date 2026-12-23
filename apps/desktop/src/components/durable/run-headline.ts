import { commandBlockKind, operationBlockKind } from "@/components/durable/workflow-state";
import type { Messages } from "@/i18n";
import { stoppedAtLimit } from "@/services/run-limits";
import type {
  DurableAgentRun,
  DurableCommandSummary,
  DurableOperationSummary,
} from "@/types/durable-agent";

export interface Headline {
  text: keyof Messages["run"]["headline"];
  mark: "working" | "decision" | "none";
}

function openWorkHeadline(
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
): Headline | null {
  const kinds = [...operations.map(operationBlockKind), ...commands.map(commandBlockKind)];

  if (kinds.includes("pending")) {
    return { text: "needsDecision", mark: "decision" };
  }

  if (kinds.includes("running")) {
    return { text: "carryingOut", mark: "working" };
  }

  if (kinds.includes("notExecuted")) {
    return { text: "approvedNotDone", mark: "decision" };
  }

  if (kinds.some((kind) => kind?.startsWith("unknown"))) {
    return { text: "outcomeUnknown", mark: "decision" };
  }

  return null;
}

/** What a run is doing now, or what it waits for. */
export function runHeadline(
  run: DurableAgentRun,
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
  loading: boolean,
): Headline {
  switch (run.status) {
    case "created":
      return { text: "starting", mark: "working" };
    case "planning":
      return { text: "planning", mark: "working" };
    case "executing_model":
      return { text: "waitingForModel", mark: "working" };
    case "executing_tools":
      return { text: "usingTools", mark: "working" };
    case "resuming":
      return { text: "continuing", mark: "working" };
    default:
      break;
  }

  const openWork = openWorkHeadline(operations, commands);

  if (openWork) {
    return openWork;
  }

  switch (run.status) {
    case "awaiting_approval":
      return { text: "needsDecision", mark: "decision" };
    case "awaiting_operation_results":
      return loading
        ? { text: "paused", mark: "none" }
        : { text: "ready", mark: "decision" };
    case "interrupted":
      return {
        text: stoppedAtLimit(run) ? "atLimit" : "stoppedEarly",
        mark: "decision",
      };
    case "cancelled":
      return { text: "cancelled", mark: "none" };
    case "failed":
      return { text: "failed", mark: "none" };
    default:
      return { text: "completed", mark: "none" };
  }
}
