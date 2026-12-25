import { CommandTestSummary } from "@/components/durable/command-test-summary";
import {
  completionPresentation,
  describeBlockers,
  describeStaleReasons,
  latestReceipt,
  parserTestSummary,
  receiptFailed,
  receiptResult,
  stringList,
  verificationSafelyPassed,
  verificationStatusMeta,
} from "@/components/durable/evidence";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { labelFor } from "@/i18n/label";
import { cn } from "@/lib/utils";
import type {
  CompletionAssessment,
  DurableVerificationStatus,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

const MAX_TAIL_CHARS = 220;

const TONE_CLASS = {
  neutral: "text-ink-muted",
  warning: "text-warning",
  danger: "text-danger",
} as const;

function lastLines(receipt: VerificationReceipt): string | null {
  const source = receipt.stderrTail?.trim() || receipt.stdoutTail?.trim() || "";
  const tail = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-2)
    .join(" / ");

  if (!tail) {
    return null;
  }

  return tail.length > MAX_TAIL_CHARS ? `…${tail.slice(-MAX_TAIL_CHARS)}` : tail;
}

export interface DurableChatVerificationSummaryProps {
  completion?: CompletionAssessment | null;
  verification?: VerificationSummary | null;
  timelineAvailable?: boolean;
  isLoading?: boolean;
  onReview?: () => void;
}

/** What confirms a finished task, in a few lines under the conversation. */
export function DurableChatVerificationSummary({
  completion = null,
  verification = null,
  timelineAvailable = true,
  isLoading = false,
  onReview,
}: DurableChatVerificationSummaryProps) {
  const { workflow } = useT();
  const t = workflow.checks;

  if (!verification && !completion && (isLoading || !timelineAvailable)) {
    return (
      <section aria-label={t.title} aria-busy={isLoading ? true : undefined}>
        <p
          role="status"
          className={cn(
            "text-[0.8125rem] leading-5",
            isLoading ? "text-ink-subtle" : "text-warning",
          )}
        >
          {isLoading ? t.loading : t.unavailable}
        </p>
      </section>
    );
  }

  const status: DurableVerificationStatus = verification?.status ?? "none";
  const safelyPassed = verificationSafelyPassed(verification);
  const meta = verificationStatusMeta(status, safelyPassed);
  const receipt = latestReceipt(verification);
  const count = verification?.receipts?.length || (receipt ? 1 : 0);
  const presentation = completion ? completionPresentation(completion, verification) : null;
  const staleReasons = describeStaleReasons(
    [
      ...stringList(completion?.staleReasons),
      ...stringList(verification?.staleReasons),
      ...stringList(receipt?.staleReasons),
    ].filter((reason) => reason !== "user_attested"),
  );
  const filesChanged = [
    ...stringList(verification?.staleReasons),
    ...stringList(receipt?.staleReasons),
  ].some((reason) => reason.startsWith("mutation_") || reason.startsWith("workspace_changed"));
  const stale = status === "stale" || receipt?.freshness === "stale" || filesChanged;
  const maybeStale =
    !stale &&
    status !== "failed" &&
    receipt?.freshness === "unknown" &&
    receipt.evidenceKind === "observed_exit";
  const cut = Boolean(
    receipt && (receipt.stdoutTruncated || receipt.stderrTruncated || receipt.omittedOutput),
  );
  const failed = status === "failed" || (receipt !== null && receiptFailed(receipt));
  const tail = receipt && receiptFailed(receipt) ? lastLines(receipt) : null;
  const blockers = describeBlockers(completion?.blockers);
  const result = receipt ? receiptResult(receipt) : null;

  let note: { tone: keyof typeof TONE_CLASS; text: string } = {
    tone: "neutral",
    text: presentation?.note ?? workflow.completion.unverified.note,
  };

  if (status === "failed") {
    note = { tone: "danger", text: t.failed };
  } else if (stale) {
    note = { tone: "warning", text: t.stale };
  } else if (status === "unverified") {
    note = { tone: "warning", text: t.unverified };
  } else if (maybeStale) {
    note = { tone: "warning", text: t.maybeStale };
  } else if (status === "partial") {
    note = { tone: "warning", text: t.partial };
  } else if (status === "passed" && !safelyPassed) {
    note = { tone: "warning", text: t.incomplete };
  } else if (status === "passed" && !presentation) {
    note = { tone: "neutral", text: workflow.completion.verification_confirmed.note };
  }

  return (
    <section
      aria-label={t.title}
      aria-busy={isLoading ? true : undefined}
      className="space-y-3 rounded-xl border border-line px-4 py-3 text-[0.8125rem] leading-5"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="font-medium text-foreground">{t.title}</h3>
        <Badge variant={meta.variant}>{meta.label}</Badge>
        {count > 0 ? <span className="text-ink-subtle">{t.count(count)}</span> : null}
        {onReview ? (
          <Button variant="secondary" size="sm" className="ml-auto" onClick={onReview}>
            {failed ? t.seeFailed : t.see}
          </Button>
        ) : null}
      </div>

      <div role="status" className={TONE_CLASS[note.tone]}>
        <p>{note.text}</p>
        {(stale || maybeStale) && staleReasons.length > 0 ? (
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {staleReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {receipt && result ? (
        <div role="group" aria-label={t.latest} className="space-y-2">
          <p className="break-all font-mono text-xs leading-5 text-foreground">
            {receipt.commandDisplay?.trim() || t.noCommand}
          </p>
          <p className="text-ink-muted">
            <span
              className={cn(
                result.variant === "success" && "text-success",
                result.variant === "danger" && "text-danger",
                result.variant === "warning" && "text-warning",
              )}
            >
              {result.label}
            </span>
            {receipt.evidenceKind === "observed_exit"
              ? null
              : `. ${labelFor(t.evidence, receipt.evidenceKind)}`}
            {receipt.terminationConfirmed ? null : `. ${t.notStopped}`}
          </p>
          {receipt.parser ? (
            <CommandTestSummary
              summary={parserTestSummary(receipt.parser)}
              truncated={cut || receipt.parser.truncatedInput}
              uncertain={receipt.parser.confidence === "low"}
              evidenceSafe={safelyPassed}
            />
          ) : null}
          {cut ? <p className="text-warning">{workflow.commands.cut}</p> : null}
          {tail ? (
            <p className="text-ink-muted">
              {t.lastLines} <span className="break-all font-mono text-xs text-danger">{tail}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {blockers.length > 0 ? (
        <div>
          <p className="text-ink-subtle">{t.missing}</p>
          <ul aria-label={t.missing} className="mt-1 list-disc space-y-0.5 pl-4 text-warning">
            {blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
