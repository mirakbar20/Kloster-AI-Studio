import { useId } from "react";
import { describeTimelineItem } from "@/components/durable/timeline-text";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { formatClock, formatNumber } from "@/i18n/format";
import { labelFor } from "@/i18n/label";
import { cn } from "@/lib/utils";
import type {
  DurableAgentRun,
  DurableRunTimeline,
  PlanRevision,
  TimelineItem,
} from "@/types/durable-agent";

const MAX_ACTIVITY_ITEMS = 100;
const MAX_DETAIL_CHARS = 280;

const MARK_CLASS: Record<TimelineItem["status"], string> = {
  ok: "text-success",
  warning: "text-warning",
  pending: "text-warning",
  error: "text-danger",
  info: "text-ink-subtle",
};

function planStepsFromUnknown(plan: unknown): string[] {
  if (!Array.isArray(plan)) {
    return [];
  }

  return plan.filter((step): step is string => typeof step === "string" && step.trim().length > 0);
}

function recordedPlan(timeline: DurableRunTimeline | null, run: DurableAgentRun): string[] {
  const latest = (timeline?.planRevisions ?? []).reduce<PlanRevision | null>(
    (current, revision) => (!current || revision.seq >= current.seq ? revision : current),
    null,
  );

  return (
    [latest?.steps, timeline?.plan, run.plan].map(planStepsFromUnknown).find(
      (steps) => steps.length > 0,
    ) ?? []
  );
}

function boundDetail(detail: string | null): string | null {
  const compact = detail?.replace(/\s+/g, " ").trim();

  if (!compact) {
    return null;
  }

  return compact.length > MAX_DETAIL_CHARS ? `${compact.slice(0, MAX_DETAIL_CHARS)}…` : compact;
}

function safeIsoTimestamp(timestamp: number): string | undefined {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function usage(used: number, limit: number | undefined): string {
  return limit === undefined
    ? formatNumber(used)
    : `${formatNumber(used)} / ${formatNumber(limit)}`;
}

interface RunDetailsProps {
  id: string;
  run: DurableAgentRun;
  timeline: DurableRunTimeline | null;
  onOpenWorkflow?: () => void;
}

/** Plan, history and limits. Useful to look into a task, not needed to decide on it. */
export function RunDetails({ id, run, timeline, onOpenWorkflow }: RunDetailsProps) {
  const { composer, run: t } = useT();
  const planHeadingId = useId();
  const activityHeadingId = useId();
  const summaryHeadingId = useId();
  const limits = timeline?.limits ?? run.loopLimits;
  const steps = recordedPlan(timeline, run);
  const activity = (timeline?.activity ?? []).slice(-MAX_ACTIVITY_ITEMS);
  const reportedSummary =
    timeline?.completion?.reportedSummary?.trim() || (run.summary ?? "").trim() || null;
  const modes: Record<string, { name: string }> = composer.modes;
  const facts = [
    [t.facts.task, run.goal],
    [t.facts.status, labelFor(t.status, run.status)],
    [t.facts.mode, modes[run.mode]?.name ?? run.mode],
    [t.facts.steps, usage(run.stepsUsed, limits?.maxSteps)],
    [t.facts.actions, usage(run.toolCallsUsed, limits?.maxToolCalls)],
    [
      t.facts.context,
      limits ? t.facts.contextValue(formatNumber(limits.maxContextChars)) : t.facts.contextUnknown,
    ],
  ];

  return (
    <div
      id={id}
      className="space-y-5 rounded-xl border border-line px-4 py-4 text-[0.8125rem] leading-5"
    >
      <dl
        aria-label={t.facts.label}
        className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-3 gap-y-1"
      >
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-ink-subtle">{label}</dt>
            <dd className="break-words text-ink-muted">{value}</dd>
          </div>
        ))}
      </dl>

      {steps.length > 0 ? (
        <section aria-labelledby={planHeadingId}>
          <h3 id={planHeadingId} className="font-medium text-foreground">
            {t.plan}
          </h3>
          <p className="mt-0.5 text-ink-subtle">{t.planNote}</p>
          <ol
            aria-labelledby={planHeadingId}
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
          <h3 id={activityHeadingId} className="font-medium text-foreground">
            {t.activity}
          </h3>
          <ol aria-labelledby={activityHeadingId} className="mt-1 divide-y divide-line/60">
            {activity.map((item) => {
              const text = describeTimelineItem(item);
              const detail = boundDetail(text.detail);

              return (
                <li key={item.id} className="flex items-start gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-ink-muted">
                      {text.title}{" "}
                      <span className={cn("ml-2", MARK_CLASS[item.status])}>
                        {labelFor(t.mark, item.status)}
                      </span>
                    </p>
                    {detail ? (
                      <p className="line-clamp-3 break-words text-ink-subtle">{detail}</p>
                    ) : null}
                  </div>
                  <time
                    className="shrink-0 tabular-nums text-ink-subtle"
                    dateTime={safeIsoTimestamp(item.timestamp)}
                  >
                    {formatClock(item.timestamp)}
                  </time>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {reportedSummary || run.status === "completed" ? (
        <section aria-labelledby={summaryHeadingId}>
          <h3 id={summaryHeadingId} className="font-medium text-foreground">
            {t.summary}
          </h3>
          <p className="mt-0.5 text-ink-subtle">{t.summaryNote}</p>
          <p className="mt-2 whitespace-pre-wrap break-words text-ink-muted">
            {reportedSummary ?? t.noSummary}
          </p>
        </section>
      ) : null}

      {onOpenWorkflow ? (
        <Button variant="secondary" size="sm" onClick={onOpenWorkflow}>
          {t.openPanel}
        </Button>
      ) : null}
    </div>
  );
}
