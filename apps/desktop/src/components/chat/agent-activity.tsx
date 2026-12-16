import type { AgentRun, AgentStep } from "@/types/agent";
import { AlertCircle, CheckCircle2, ChevronDown, ListChecks, Loader2, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

interface AgentActivityProps {
  run: AgentRun | null;
  steps: AgentStep[];
  running: boolean;
}

function StepIcon({ step }: { step: AgentStep }) {
  if (step.kind === "plan") {
    return <ListChecks className="size-3.5 text-info" aria-hidden="true" />;
  }

  if (step.kind === "finish") {
    return <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />;
  }

  if (step.kind === "error") {
    return <AlertCircle className="size-3.5 text-danger" aria-hidden="true" />;
  }

  return <Wrench className="size-3.5 text-accent" aria-hidden="true" />;
}

export function AgentActivity({ run, steps, running }: AgentActivityProps) {
  if (!running && !run && steps.length === 0) {
    return null;
  }

  const statusLabel = running
    ? "Running"
    : run?.status === "completed"
      ? "Completed"
      : run?.status === "cancelled"
        ? "Cancelled"
        : run?.status === "error"
          ? "Failed"
          : run?.status === "running"
            ? "Interrupted"
            : "Idle";

  return (
    <details open={running} className="group border-b border-line bg-white/[0.015]">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2 text-xs text-ink-muted transition-colors hover:text-foreground">
        <ChevronDown
          className="size-3.5 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
        <span className="font-medium">Agent activity</span>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 text-2xs",
            running ? "text-accent" : "text-ink-subtle",
          )}
        >
          {running ? <Loader2 className="size-3 animate-spin" aria-hidden="true" /> : null}
          {statusLabel}
        </span>
        <span className="ml-auto text-2xs text-ink-subtle">
          {steps.length} step{steps.length === 1 ? "" : "s"}
        </span>
      </summary>

      <div className="scrollbar-thin max-h-52 overflow-y-auto px-4 pb-3">
        {steps.length === 0 && running ? (
          <p className="text-2xs text-ink-subtle">Starting the read-only agent…</p>
        ) : null}

        <ol className="space-y-1.5">
          {steps.map((step) => (
            <li
              key={step.id}
              className="flex items-start gap-2 rounded-md border border-line/70 bg-white/[0.02] px-2.5 py-1.5"
            >
              <span className="mt-0.5">
                <StepIcon step={step} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-2xs font-medium text-foreground">{step.title}</span>
                  <span
                    className={cn(
                      "text-2xs",
                      step.status === "error"
                        ? "text-danger"
                        : step.status === "ok"
                          ? "text-success"
                          : "text-ink-subtle",
                    )}
                  >
                    {step.status}
                  </span>
                </div>
                {step.detail ? (
                  <p
                    className="mt-0.5 line-clamp-3 whitespace-pre-wrap break-words font-mono text-[0.65rem] leading-4 text-ink-subtle"
                    title={step.detail}
                  >
                    {step.detail}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>

        {run?.summary && !running ? (
          <p className="mt-2 border-t border-line/70 pt-2 text-2xs leading-4 text-ink-muted">
            {run.summary}
          </p>
        ) : null}

        {run?.error && !running ? (
          <p className="mt-2 border-t border-line/70 pt-2 text-2xs leading-4 text-danger">
            {run.error}
          </p>
        ) : null}
      </div>
    </details>
  );
}
