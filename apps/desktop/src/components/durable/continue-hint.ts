import type { Messages } from "@/i18n";
import { limitExtension, reachedLimit } from "@/services/run-limits";
import type { DurableAgentRun } from "@/types/durable-agent";

/** What pressing Continue does, and how much more it allows after a limit. */
export function continueHint(run: DurableAgentRun, t: Messages["run"]): string {
  const extension = limitExtension(run);
  const reached = reachedLimit(run);

  if (extension && reached) {
    const used =
      reached.kind === "steps" ? t.limitSteps(reached.limit) : t.limitActions(reached.limit);
    return t.continueAtLimit(used, extension.additionalSteps, extension.additionalToolCalls);
  }

  return run.status === "interrupted" ? t.continueInterrupted : t.continueReady;
}
