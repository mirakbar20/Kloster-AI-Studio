import { CONTEXT_LIMITS } from "@kloster/agent-core";
import type { DurableAgentRun, DurableLoopLimits, LimitExtension } from "@/types/durable-agent";

const ALLOWANCE = {
  edit: { steps: 10, toolCalls: 40 },
  agent: { steps: 25, toolCalls: 100 },
} as const;

function allowanceFor(mode: string) {
  return mode === "edit" ? ALLOWANCE.edit : ALLOWANCE.agent;
}

export function loopLimitsForMode(
  mode: "edit" | "agent",
  maxContextChars: number = CONTEXT_LIMITS.defaultDurableChars,
): DurableLoopLimits {
  const { steps, toolCalls } = allowanceFor(mode);
  return {
    maxSteps: steps,
    maxContextChars,
    maxToolCalls: toolCalls,
    toolTimeoutMs: 30_000,
    maxDuplicateToolCalls: 3,
    requirePlan: true,
  };
}

export interface ReachedLimit {
  kind: "steps" | "actions";
  limit: number;
}

/** The limit a task used up, or null while it may still go on. */
export function reachedLimit(run: DurableAgentRun): ReachedLimit | null {
  const limits = run.loopLimits;

  if (!limits) {
    return null;
  }

  if (run.stepsUsed >= limits.maxSteps) {
    return { kind: "steps", limit: limits.maxSteps };
  }

  return run.toolCallsUsed >= limits.maxToolCalls
    ? { kind: "actions", limit: limits.maxToolCalls }
    : null;
}

export function stoppedAtLimit(run: DurableAgentRun): boolean {
  return (
    run.status === "interrupted" &&
    (run.errorCode === "step_limit_reached" || run.errorCode === "tool_limit_reached")
  );
}

/** What the user allows by continuing a task that used up a limit. */
export function limitExtension(run: DurableAgentRun): LimitExtension | null {
  if (reachedLimit(run) === null) {
    return null;
  }

  const { steps, toolCalls } = allowanceFor(run.mode);
  return { additionalSteps: steps, additionalToolCalls: toolCalls };
}
