import { Activity, ListChecks } from "lucide-react";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  DurableAgentRun,
  DurableRunTimeline,
  PlanRevision,
  TimelineItem,
} from "@/types/durable-agent";

const MAX_ACTIVITY_ITEMS = 100;
const MAX_DETAIL_CHARS = 280;

function activityStatusVariant(
  status: TimelineItem["status"],
): "neutral" | "success" | "warning" | "danger" {
  switch (status) {
    case "ok":
      return "success";
    case "warning":
    case "pending":
      return "warning";
    case "error":
      return "danger";
    default:
      return "neutral";
  }
}

function planStepsFromUnknown(plan: unknown): string[] {
  if (!Array.isArray(plan)) {
    return [];
  }

  return plan.filter((step): step is string => typeof step === "string" && step.trim().length > 0);
}

function selectRecordedPlan(
  timeline: DurableRunTimeline | null,
  run: DurableAgentRun,
): { steps: string[]; revision: PlanRevision | null } {
  const revisions = timeline?.planRevisions ?? [];
  const latest = revisions.reduce<PlanRevision | null>(
    (current, revision) => (!current || revision.seq >= current.seq ? revision : current),
    null,
  );
  const latestSteps = latest?.steps.filter((step) => step.trim().length > 0) ?? [];

  if (latest && latestSteps.length > 0) {
    return { steps: latestSteps, revision: latest };
  }

  const timelinePlan = (timeline?.plan ?? []).filter((step) => step.trim().length > 0);

  if (timelinePlan.length > 0) {
    return { steps: timelinePlan, revision: null };
  }

  return { steps: planStepsFromUnknown(run.plan), revision: null };
}

function boundDetail(detail: string | null): string | null {
  const compact = detail?.replace(/\s+/g, " ").trim();

  if (!compact) {
    return null;
  }

  return compact.length > MAX_DETAIL_CHARS ? `${compact.slice(0, MAX_DETAIL_CHARS)}…` : compact;
}

function formatItemTime(timestamp: number): string {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function safeIsoTimestamp(timestamp: number): string | undefined {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function usage(used: number, limit: number | undefined): string {
  const formatted = used.toLocaleString("en-US");
  return limit === undefined ? formatted : `${formatted} / ${limit.toLocaleString("en-US")}`;
}

interface RunDetailsProps {
  id: string;
  run: DurableAgentRun;
  timeline: DurableRunTimeline | null;
  onOpenWorkflow?: () => void;
}

/** Plan, activity, budgets, and raw state. Useful to inspect a run, not needed to decide on it. */
export function RunDetails({ id, run, timeline, onOpenWorkflow }: RunDetailsProps) {
  const planHeadingId = useId();
  const activityHeadingId = useId();
  const limits = timeline?.limits ?? run.loopLimits;
  const { steps, revision } = selectRecordedPlan(timeline, run);
  const activity = (timeline?.activity ?? []).slice(-MAX_ACTIVITY_ITEMS);
  const reportedSummary =
    timeline?.completion?.reportedSummary?.trim() || (run.summary ?? "").trim() || null;
  const facts = [
    { label: "Task", value: run.goal },
    { label: "Status", value: run.status, mono: true },
    { label: "Mode", value: run.mode },
    { label: "Run version", value: String(run.runVersion) },
    { label: "Steps", value: usage(run.stepsUsed, limits?.maxSteps) },
    { label: "Tool calls", value: usage(run.toolCallsUsed, limits?.maxToolCalls) },
    {
      label: "Context limit",
      value: limits
        ? `${limits.maxContextChars.toLocaleString("en-US")} characters`
        : "Not reported",
    },
  ];

  return (
    <div id={id} className="space-y-5 rounded-xl border border-line px-4 py-4 text-xs leading-5">
      <dl
        aria-label="Run facts"
        className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-ink-muted"
      >
        {facts.map((fact) => (
          <div key={fact.label} className="contents">
            <dt className="text-ink-subtle">{fact.label}</dt>
            <dd className={fact.mono ? "break-words font-mono" : "break-words"}>{fact.value}</dd>
          </div>
        ))}
      </dl>

      {steps.length > 0 ? (
        <section aria-labelledby={planHeadingId}>
          <h3 id={planHeadingId} className="flex items-center gap-1.5 font-medium text-foreground">
            <ListChecks className="size-3.5 text-ink-subtle" aria-hidden="true" />
            Recorded plan
          </h3>
          <p className="mt-0.5 text-ink-subtle">
            For reference only. It does not track per-step completion.
            {revision ? ` Plan revision ${revision.seq}.` : ""}
          </p>
          <ol
            aria-label="Recorded plan steps"
            className="mt-2 list-decimal space-y-1 pl-5 text-ink-muted marker:text-ink-subtle"
          >
            {steps.map((step, index) => (
              <li key={`${index}-${step}`} className="break-words">
                {step}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {activity.length > 0 ? (
        <section aria-labelledby={activityHeadingId}>
          <h3
            id={activityHeadingId}
            className="flex items-center gap-1.5 font-medium text-foreground"
          >
            <Activity className="size-3.5 text-ink-subtle" aria-hidden="true" />
            Activity
          </h3>
          <ol aria-label="Run activity" className="mt-1 divide-y divide-line/60">
            {activity.map((item) => {
              const detail = boundDetail(item.detail);

              return (
                <li key={item.id} className="flex items-start gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="break-words text-ink-muted">{item.title}</span>
                      <Badge variant={activityStatusVariant(item.status)}>{item.status}</Badge>
                    </div>
                    {detail ? (
                      <p className="line-clamp-3 break-words text-ink-subtle">{detail}</p>
                    ) : null}
                  </div>
                  <time
                    className="shrink-0 tabular-nums text-ink-subtle"
                    dateTime={safeIsoTimestamp(item.timestamp)}
                  >
                    {formatItemTime(item.timestamp)}
                  </time>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {reportedSummary || run.status === "completed" ? (
        <section aria-label="Model-reported summary">
          <h3 className="font-medium text-foreground">Model-reported summary</h3>
          <p className="mt-0.5 text-ink-subtle">
            Reported by the model — not verified by evidence.
          </p>
          <p className="mt-2 whitespace-pre-wrap break-words text-ink-muted">
            {reportedSummary ?? "No model-reported summary recorded."}
          </p>
        </section>
      ) : null}

      {onOpenWorkflow ? (
        <Button variant="secondary" size="sm" onClick={onOpenWorkflow}>
          Open Agent panel
        </Button>
      ) : null}
    </div>
  );
}
