import { useId, useMemo } from "react";
import { CommandTestSummary } from "@/components/durable/command-test-summary";
import {
  completionPresentation,
  describeBlockers,
  describeStaleReasons,
  parserTestSummary,
  receiptHasGreenEligibleEvidence,
  receiptResult,
  receiptTimestamp,
  sortReceiptsLatestFirst,
  stringList,
  verificationSafelyPassed,
  verificationStatusMeta,
} from "@/components/durable/evidence";
import { PanelSection } from "@/components/durable/panel-section";
import { Badge } from "@/components/ui/badge";
import { TextPreview } from "@/components/ui/text-preview";
import { useT, type Messages } from "@/i18n";
import { formatDateTime } from "@/i18n/format";
import { labelFor } from "@/i18n/label";
import type {
  CompletionAssessment,
  CompletionExecutionSummary,
  DurableRunTimeline,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

export const DURABLE_COMMANDS_SECTION_ID = "durable-commands";
const MAX_HISTORY_RECEIPTS = 20;

/** Who saw the result, and whether it is still up to date. */
export function ReceiptEvidence({
  receipt,
  extraStaleReasons = [],
}: {
  receipt: VerificationReceipt;
  extraStaleReasons?: readonly string[];
}) {
  const t = useT().workflow.checks;
  const reasons = [...stringList(receipt.staleReasons), ...stringList(extraStaleReasons)];
  const freshness =
    receipt.freshness === "fresh" && reasons.length > 0 ? "stale" : receipt.freshness;

  return (
    <>
      <Badge variant={receipt.evidenceKind === "observed_exit" ? "neutral" : "warning"}>
        {labelFor(t.evidence, receipt.evidenceKind)}
      </Badge>
      <Badge variant={freshness === "fresh" ? "neutral" : "warning"}>
        {labelFor(t.freshness, freshness)}
      </Badge>
    </>
  );
}

function executionLines(
  summary: CompletionExecutionSummary | null | undefined,
  t: Messages["workflow"]["checks"],
): string {
  if (!summary) {
    return t.nothingHappened;
  }

  const parts = [
    summary.succeededOperations > 0 && t.did.filesDone(summary.succeededOperations),
    summary.failedOperations > 0 && t.did.filesFailed(summary.failedOperations),
    summary.rejectedOperations > 0 && t.did.filesRejected(summary.rejectedOperations),
    summary.unknownOperations > 0 && t.did.filesUnknown(summary.unknownOperations),
    summary.succeededCommands > 0 && t.did.commandsDone(summary.succeededCommands),
    summary.failedCommands > 0 && t.did.commandsFailed(summary.failedCommands),
    summary.rejectedCommands > 0 && t.did.commandsRejected(summary.rejectedCommands),
    summary.timedOutCommands > 0 && t.did.commandsTimedOut(summary.timedOutCommands),
    summary.cancelledCommands > 0 && t.did.commandsCancelled(summary.cancelledCommands),
    summary.unknownCommands > 0 && t.did.commandsUnknown(summary.unknownCommands),
    summary.attestedCommands > 0 && t.did.commandsRecorded(summary.attestedCommands),
  ].filter(Boolean);

  return parts.length > 0 ? `${parts.join(", ")}.` : t.nothingHappened;
}

function CompletionGroup({
  completion,
  verification,
}: {
  completion: CompletionAssessment;
  verification: VerificationSummary | null;
}) {
  const { run, workflow } = useT();
  const t = workflow.checks;
  const { label, note } = completionPresentation(completion, verification);
  const blockers = describeBlockers(completion.blockers);

  return (
    <div role="group" aria-label={label} className="space-y-2">
      <div>
        <p className="font-medium text-foreground">{label}</p>
        <p className="text-ink-muted">{note}</p>
      </div>
      <div>
        <p className="text-ink-subtle">{t.happened}</p>
        <p className="break-words text-ink-muted">
          {executionLines(completion.executionSummary, t)}
        </p>
      </div>
      <div>
        <p className="text-ink-subtle">{run.summary}</p>
        <p className="whitespace-pre-wrap break-words text-ink-muted">
          {completion.reportedSummary?.trim() || run.noSummary}
        </p>
      </div>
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
    </div>
  );
}

function ReceiptOutput({ receipt }: { receipt: VerificationReceipt }) {
  const { workflow } = useT();
  const t = workflow.checks;
  const previews = [
    [t.outputStart, receipt.stdoutHead],
    [t.outputEnd, receipt.stdoutTail],
    [t.errorsStart, receipt.stderrHead],
    [t.errorsEnd, receipt.stderrTail],
  ].filter(([, content]) => typeof content === "string" && content.length > 0);
  const cut = receipt.stdoutTruncated || receipt.stderrTruncated || receipt.omittedOutput;

  return (
    <>
      {cut ? <p className="text-warning">{workflow.commands.cut}</p> : null}
      {previews.map(([label, content]) => (
        <TextPreview key={label} label={label} content={content} />
      ))}
    </>
  );
}

function ReceiptLine({
  receipt,
  extraStaleReasons,
}: {
  receipt: VerificationReceipt;
  extraStaleReasons?: readonly string[];
}) {
  const { run, workflow } = useT();
  const t = workflow.checks;
  const result = receiptResult(receipt);

  return (
    <>
      <p className="break-all font-mono text-xs leading-5 text-foreground">
        {receipt.commandDisplay?.trim() || t.noCommand}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={result.variant}>{result.label}</Badge>
        <ReceiptEvidence receipt={receipt} extraStaleReasons={extraStaleReasons} />
        {receipt.terminationConfirmed ? null : <Badge variant="warning">{t.notStopped}</Badge>}
      </div>
      <p className="break-words text-ink-subtle">
        {[
          labelFor(t.kind, receipt.kind),
          run.folder(receipt.cwdRelative?.trim() || "."),
          t.ranAt(formatDateTime(receiptTimestamp(receipt) || null)),
        ].join(", ")}
      </p>
    </>
  );
}

export interface DurableVerificationSectionProps {
  timeline?: DurableRunTimeline | null;
  completion?: CompletionAssessment | null;
  verification?: VerificationSummary | null;
  isLoading?: boolean;
  errorMessage?: string | null;
  commandsHref?: string;
}

/** Everything that shows whether the result works: the latest check, its output and the history. */
export function DurableVerificationSection({
  timeline = null,
  completion = timeline?.completion ?? null,
  verification = timeline?.verification ?? null,
  isLoading = false,
  errorMessage = null,
  commandsHref = `#${DURABLE_COMMANDS_SECTION_ID}`,
}: DurableVerificationSectionProps) {
  const t = useT().workflow.checks;
  const latestHeadingId = useId();
  const receipt = verification?.currentReceipt ?? null;
  const status = verificationStatusMeta(
    verification?.status ?? "none",
    verificationSafelyPassed(verification) && receiptHasGreenEligibleEvidence(receipt),
  );
  const staleReasons = describeStaleReasons(verification?.staleReasons, receipt?.staleReasons);
  const receipts = useMemo(
    () => sortReceiptsLatestFirst(verification?.receipts ?? []),
    [verification?.receipts],
  );
  const shown = receipts.slice(0, MAX_HISTORY_RECEIPTS);

  return (
    <PanelSection title={t.title} aside={<Badge variant={status.variant}>{status.label}</Badge>}>
      {errorMessage ? (
        <p className="text-danger" role="alert">
          {errorMessage}
        </p>
      ) : null}

      {isLoading && !completion && !verification ? (
        <p className="text-ink-subtle">{t.loading}</p>
      ) : (
        <>
          <p className="text-ink-subtle">{t.detail}</p>
          {completion ? (
            <CompletionGroup completion={completion} verification={verification} />
          ) : null}

          <section aria-labelledby={latestHeadingId} className="space-y-2">
            <h4 id={latestHeadingId} className="font-medium text-foreground">
              {t.latest}
            </h4>
            {staleReasons.length > 0 || verification?.status === "stale" ? (
              <div className="text-warning">
                <p>{t.stale}</p>
                <ul aria-label={t.stale} className="mt-1 list-disc space-y-0.5 pl-4">
                  {staleReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {receipt ? (
              <>
                <ReceiptLine receipt={receipt} extraStaleReasons={verification?.staleReasons} />
                {receipt.parser ? (
                  <CommandTestSummary
                    summary={parserTestSummary(receipt.parser)}
                    truncated={
                      receipt.parser.truncatedInput ||
                      receipt.stdoutTruncated ||
                      receipt.stderrTruncated ||
                      receipt.omittedOutput
                    }
                    uncertain={receipt.parser.confidence === "low"}
                    evidenceSafe={receiptHasGreenEligibleEvidence(receipt)}
                  />
                ) : null}
                <ReceiptOutput receipt={receipt} />
                <a
                  href={commandsHref}
                  className="inline-block rounded-sm text-foreground underline decoration-line-strong underline-offset-4 hover:decoration-foreground"
                >
                  {t.toCommands}
                </a>
              </>
            ) : (
              <p className="text-ink-subtle">{t.noLatest}</p>
            )}
          </section>

          {receipts.length > 0 ? (
            <details>
              <summary className="w-fit cursor-pointer rounded-sm text-ink-muted hover:text-foreground">
                {t.earlier} ({receipts.length})
              </summary>
              {receipts.length > shown.length ? (
                <p className="mt-2 text-ink-subtle">
                  {t.showingLatest(shown.length, receipts.length)}
                </p>
              ) : null}
              <ol aria-label={t.earlier} className="mt-2 divide-y divide-line border-y border-line">
                {shown.map((item, index) => (
                  <li
                    key={`${item.commandId}-${item.executionAttemptId ?? "attempt"}-${index}`}
                    className="space-y-1.5 py-2.5"
                  >
                    <ReceiptLine receipt={item} />
                  </li>
                ))}
              </ol>
            </details>
          ) : null}
        </>
      )}
    </PanelSection>
  );
}
