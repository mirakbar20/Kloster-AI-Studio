import { CONTEXT_LIMITS } from "@kloster/agent-core";
import type { DurableAgentRun, DurableLoopLimits, LimitExtension } from "@/types/durable-agent";

const ALLOWANCE = {
  edit: { steps: 10, toolCalls: 40 },
  agent: { steps: 25, toolCalls: 100 },
} as const;

function allowanceFor(mode: string) {
  return mode === "edit" ? ALLOWANCE.edit : ALLOWANCE.agent;
}

export function loopLimitsForMode(mode: "edit" | "agent"): DurableLoopLimits {
  const { steps, toolCalls } = allowanceFor(mode);
  return {
    maxSteps: steps,
    maxContextChars: CONTEXT_LIMITS.defaultDurableChars,
    maxToolCalls: toolCalls,
    toolTimeoutMs: 30_000,
    maxDuplicateToolCalls: 3,
    requirePlan: true,
  };
}

/** The limit a task used up, described for the user, or null while it may still go on. */
export function reachedLimit(run: DurableAgentRun): string | null {
  const limits = run.loopLimits;

  if (!limits) {
    return null;
  }

  if (run.stepsUsed >= limits.maxSteps) {
    return `${limits.maxSteps} steps`;
  }

  return run.toolCallsUsed >= limits.maxToolCalls ? `${limits.maxToolCalls} tool calls` : null;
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
