import { ListChecks, ShieldCheck } from "lucide-react";
import { useId, useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import type { TestSummary } from "@/lib/test-summary";
import type {
  CompletionAssessment,
  CompletionExecutionSummary,
  DurableConfidence,
  DurableFreshness,
  DurableRunTimeline,
  DurableVerificationStatus,
  ParsedTestSummary,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

type BadgeVariant = "neutral" | "accent" | "success" | "warning" | "danger" | "outline" | "planned";

export const DURABLE_COMMANDS_SECTION_ID = "durable-commands";
const COMMANDS_SECTION_HREF = `#${DURABLE_COMMANDS_SECTION_ID}`;
const MAX_HISTORY_RECEIPTS = 20;
const MAX_FAILURE_LINES = 8;

function normalizedText(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function stringList(values: readonly string[] | null | undefined): string[] {
  if (!Array.isArray(values)) {
    return [];
  }

  return values.filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
}

function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const value of values) {
    if (!seen.has(value)) {
      seen.add(value);
      unique.push(value);
    }
  }

  return unique;
}

function mergeReasons(...groups: Array<readonly string[] | null | undefined>): string[] {
  return uniqueStrings(groups.flatMap((group) => stringList(group)));
}

function formatTimestamp(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "time unavailable";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "time unavailable";
  }

  return date.toISOString();
}

function countPhrase(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function isQualifyingVerificationKind(kind: string, confidence: string): boolean {
  return (
    (kind === "test" || kind === "build" || kind === "lint" || kind === "typecheck") &&
    confidence !== "low"
  );
}

function receiptHasGreenEligibleEvidence(
  receipt: VerificationReceipt | null | undefined,
): boolean {
  if (!receipt) {
    return false;
  }

  if (receipt.evidenceKind !== "observed_exit") {
    return false;
  }

  if (!isQualifyingVerificationKind(receipt.kind, receipt.kindConfidence)) {
    return false;
  }

  if (receipt.executionState !== "succeeded") {
    return false;
  }

  if (receipt.exitCode !== 0) {
    return false;
  }

  if (receipt.timedOut || receipt.cancelled) {
    return false;
  }

  if (!receipt.terminationConfirmed) {
    return false;
  }

  if (receipt.freshness !== "fresh") {
    return false;
  }

  if (stringList(receipt.staleReasons).length > 0) {
    return false;
  }

  if (receipt.stdoutTruncated || receipt.stderrTruncated || receipt.omittedOutput) {
    return false;
  }

  if (
    receipt.parser &&
    (receipt.parser.truncatedInput ||
      receipt.parser.confidence === "low" ||
      receipt.parser.failed > 0 ||
      receipt.parser.passed + receipt.parser.failed <= 0)
  ) {
    return false;
  }

  return true;
}

function receiptTimestamp(receipt: VerificationReceipt): number {
  const finished = receipt.finishedAt;
  if (finished !== null && finished !== undefined && Number.isFinite(finished)) {
    return finished;
  }

  const started = receipt.startedAt;
  if (started !== null && started !== undefined && Number.isFinite(started)) {
    return started;
  }

  return 0;
}

function sortReceiptsLatestFirst(
  receipts: readonly VerificationReceipt[],
): VerificationReceipt[] {
  return [...receipts].sort((left, right) => {
    const timeDelta = receiptTimestamp(right) - receiptTimestamp(left);
    if (timeDelta !== 0) {
      return timeDelta;
    }

    const checkpointDelta = (right.checkpointSeq ?? 0) - (left.checkpointSeq ?? 0);
    if (checkpointDelta !== 0) {
      return checkpointDelta;
    }

    return (right.modelTurnIndex ?? 0) - (left.modelTurnIndex ?? 0);
  });
}

function testSummaryFromParser(parser: ParsedTestSummary): TestSummary {
  return {
    passed: parser.passed,
    failed: parser.failed,
    ignored: parser.ignored,
    skipped: parser.skipped,
    failures: parser.failureNames ?? [],
  };
}

export function TextPreview({
  label,
  ariaLabel,
  content,
}: {
  label: string;
  ariaLabel: string;
  content: string;
}) {
  return (
    <div>
      <p className="mb-1 text-2xs text-ink-subtle">{label}</p>
      <pre
        aria-label={ariaLabel}
        className="scrollbar-thin max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-[#0b0e13] p-2 font-mono text-[0.65rem] leading-4 text-ink-muted"
      >
        {content || "(empty)"}
      </pre>
    </div>
  );
}

export interface CommandTestSummaryProps {
  summary: TestSummary;
  framework?: string | null;
  confidence?: DurableConfidence | null;
  parserVersion?: string | null;
  truncatedInput?: boolean;
  evidenceSafe?: boolean;
  advisoryNote?: string | null;
}

export function CommandTestSummary({
  summary,
  framework = null,
  confidence = null,
  parserVersion = null,
  truncatedInput = false,
  evidenceSafe = true,
  advisoryNote = undefined,
}: CommandTestSummaryProps) {
  const passedPositive =
    evidenceSafe &&
    summary.passed > 0 &&
    summary.failed === 0 &&
    !truncatedInput &&
    confidence !== "low";
  const autoAdvisory = framework || confidence || parserVersion;
  const advisory =
    advisoryNote === undefined
      ? autoAdvisory
        ? `Advisory only — ${parserVersion ? `${parserVersion}, ` : ""}parsed from bounded command output, not independent proof.`
        : null
      : advisoryNote;

  return (
    <div role="group" aria-label="Test summary" className="space-y-1.5 border-t border-line px-3 py-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-2xs text-ink-subtle">Tests</span>
        {framework ? <Badge variant="neutral">{framework}</Badge> : null}
        <Badge variant={passedPositive ? "success" : "neutral"}>{summary.passed} passed</Badge>
        {summary.failed > 0 ? <Badge variant="danger">{summary.failed} failed</Badge> : null}
        {summary.ignored > 0 ? <Badge variant="neutral">{summary.ignored} ignored</Badge> : null}
        {summary.skipped > 0 ? <Badge variant="warning">{summary.skipped} skipped</Badge> : null}
        {confidence ? (
          <Badge variant={confidence === "low" ? "warning" : "neutral"}>
            {confidence} confidence
          </Badge>
        ) : null}
        {truncatedInput ? <Badge variant="warning">truncated input</Badge> : null}
      </div>
      {advisory ? <p className="text-2xs leading-4 text-ink-subtle">{advisory}</p> : null}
      {summary.failures.length > 0 ? (
        <div>
          <p className="text-2xs text-ink-subtle">Failed tests</p>
          <ul className="mt-1 space-y-0.5" aria-label="Failed tests">
            {summary.failures.slice(0, MAX_FAILURE_LINES).map((failure) => (
              <li
                key={failure}
                className="truncate font-mono text-[0.65rem] text-danger"
                title={failure}
              >
                {failure}
              </li>
            ))}
          </ul>
          {summary.failures.length > MAX_FAILURE_LINES ? (
            <p className="mt-1 text-2xs text-ink-subtle">
              +{summary.failures.length - MAX_FAILURE_LINES} more failures
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function completionLabel(kind: CompletionAssessment["kind"] | null | undefined): string {
  switch (kind) {
    case "execution_confirmed":
      return "Execution confirmed";
    case "partially_verified":
      return "Partially verified";
    case "verification_confirmed":
      return "Verification confirmed";
    case "unverified":
    default:
      return "Unverified";
  }
}

function completionVariant(
  kind: CompletionAssessment["kind"] | null | undefined,
  verification: VerificationSummary | null | undefined,
): BadgeVariant {
  switch (kind) {
    case "execution_confirmed":
      return "neutral";
    case "partially_verified":
      return "warning";
    case "verification_confirmed":
      if (!verification) {
        return "warning";
      }

      if (verification.status !== "passed") {
        return "warning";
      }

      if (
        !verification.currentReceipt ||
        !receiptHasGreenEligibleEvidence(verification.currentReceipt)
      ) {
        return "warning";
      }

      return stringList(verification.staleReasons).length > 0 ? "warning" : "success";
    case "unverified":
    default:
      return "neutral";
  }
}

function verificationStatusMeta(
  status: DurableVerificationStatus,
  currentReceipt: VerificationReceipt | null,
): { label: string; variant: BadgeVariant } {
  switch (status) {
    case "passed":
      return {
        label: "Passed",
        variant: receiptHasGreenEligibleEvidence(currentReceipt) ? "success" : "warning",
      };
    case "failed":
      return { label: "Failed", variant: "danger" };
    case "stale":
      return { label: "Stale", variant: "warning" };
    case "partial":
      return { label: "Partial", variant: "warning" };
    case "unverified":
      return { label: "Unverified", variant: "warning" };
    case "none":
    default:
      return { label: "No verification", variant: "neutral" };
  }
}

function receiptExecutionMeta(receipt: VerificationReceipt): {
  label: string;
  variant: BadgeVariant;
} {
  const green = receiptHasGreenEligibleEvidence(receipt);

  switch (receipt.executionState) {
    case "succeeded":
      return { label: "succeeded", variant: green ? "success" : "neutral" };
    case "failed":
      return { label: "failed", variant: "danger" };
    case "timed_out":
      return { label: "timed_out", variant: "danger" };
    case "cancelled":
      return { label: "cancelled", variant: "neutral" };
    case "unknown":
      return { label: "unknown", variant: "warning" };
    default:
      return { label: receipt.executionState, variant: "neutral" };
  }
}

function exitCodeMeta(receipt: VerificationReceipt): { label: string; variant: BadgeVariant } {
  if (receipt.exitCode === null || receipt.exitCode === undefined) {
    return { label: "exit not observed", variant: "neutral" };
  }

  if (receipt.exitCode === 0) {
    return {
      label: "exit 0",
      variant: receiptHasGreenEligibleEvidence(receipt) ? "success" : "neutral",
    };
  }

  return { label: `exit ${receipt.exitCode}`, variant: "danger" };
}

function freshnessMeta(
  freshness: DurableFreshness,
  staleReasons: readonly string[],
): { label: string; variant: BadgeVariant } {
  if (freshness === "fresh") {
    return { label: "Fresh", variant: "neutral" };
  }

  if (freshness === "stale") {
    const reasons = uniqueStrings(stringList(staleReasons));
    return {
      label: reasons.length > 0 ? `Stale — ${reasons.join("; ")}` : "Stale",
      variant: "warning",
    };
  }

  return { label: "Unknown", variant: "warning" };
}

function evidenceMeta(evidenceKind: VerificationReceipt["evidenceKind"]): {
  label: string;
  variant: BadgeVariant;
} {
  switch (evidenceKind) {
    case "observed_exit":
      return { label: "Observed exit code", variant: "neutral" };
    case "user_attested":
      return { label: "User-attested — no observed exit code", variant: "warning" };
    case "timed_out":
      return { label: "Timed out — no completed exit code", variant: "warning" };
    case "cancelled":
      return { label: "Cancelled", variant: "neutral" };
    case "unknown":
      return { label: "Unknown outcome", variant: "warning" };
    default:
      return { label: String(evidenceKind), variant: "neutral" };
  }
}

export function ReceiptFreshnessBadge({
  receipt,
  extraStaleReasons = [],
}: {
  receipt: VerificationReceipt;
  extraStaleReasons?: readonly string[];
}) {
  const reasons = mergeReasons(receipt.staleReasons, extraStaleReasons);
  const freshness: DurableFreshness =
    receipt.freshness === "fresh" && reasons.length > 0 ? "stale" : receipt.freshness;
  const meta = freshnessMeta(freshness, reasons);

  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

export function ReceiptEvidenceBadge({ receipt }: { receipt: VerificationReceipt }) {
  const meta = evidenceMeta(receipt.evidenceKind);
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

function executionSummaryText(summary: CompletionExecutionSummary | null | undefined): string {
  if (!summary) {
    return "No observed file operations or commands.";
  }

  const parts: string[] = [];
  const add = (count: number, singular: string, label: string) => {
    if (count > 0) {
      parts.push(`${countPhrase(count, singular)} ${label}`);
    }
  };

  add(summary.succeededOperations, "operation", "succeeded");
  add(summary.failedOperations, "operation", "failed");
  add(summary.rejectedOperations, "operation", "rejected");
  add(summary.unknownOperations, "operation", "unknown");
  add(summary.succeededCommands, "command", "succeeded");
  add(summary.failedCommands, "command", "failed");
  add(summary.rejectedCommands, "command", "rejected");
  add(summary.timedOutCommands, "command", "timed out");
  add(summary.cancelledCommands, "command", "cancelled");
  add(summary.unknownCommands, "command", "unknown");
  add(summary.attestedCommands, "command", "user-attested");

  return parts.length > 0 ? parts.join(" · ") : "No observed file operations or commands.";
}

function BoundedOutputPreviews({ receipt }: { receipt: VerificationReceipt }) {
  const outputTruncated = Boolean(receipt.stdoutTruncated || receipt.stderrTruncated);
  const parserTruncated = Boolean(receipt.parser?.truncatedInput);
  const omittedOutput = Boolean(receipt.omittedOutput);
  const previews = [
    {
      key: "stdout-head",
      label: "stdout (head)",
      ariaLabel: "Verification stdout head",
      content: receipt.stdoutHead,
    },
    {
      key: "stdout-tail",
      label: "stdout (tail)",
      ariaLabel: "Verification stdout tail",
      content: receipt.stdoutTail,
    },
    {
      key: "stderr-head",
      label: "stderr (head)",
      ariaLabel: "Verification stderr head",
      content: receipt.stderrHead,
    },
    {
      key: "stderr-tail",
      label: "stderr (tail)",
      ariaLabel: "Verification stderr tail",
      content: receipt.stderrTail,
    },
  ].filter((preview) => typeof preview.content === "string" && preview.content.length > 0);

  if (!outputTruncated && !parserTruncated && !omittedOutput && previews.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2">
      {outputTruncated ? (
        <p className="text-2xs leading-4 text-warning" role="status">
          Output was truncated — verification evidence is incomplete.
        </p>
      ) : null}
      {parserTruncated ? (
        <p className="text-2xs leading-4 text-warning" role="status">
          Parser input was truncated — parsed test counts may be incomplete.
        </p>
      ) : null}
      {omittedOutput ? (
        <p className="text-2xs leading-4 text-warning" role="status">
          Some output was omitted from this bounded preview.
        </p>
      ) : null}
      {previews.map((preview) => (
        <TextPreview
          key={preview.key}
          label={preview.label}
          ariaLabel={preview.ariaLabel}
          content={preview.content}
        />
      ))}
    </div>
  );
}

function CompletionAssessmentGroup({
  completion,
  verification,
}: {
  completion: CompletionAssessment | null | undefined;
  verification: VerificationSummary | null | undefined;
}) {
  const kind = completion?.kind ?? "unverified";
  const label = completionLabel(kind);
  const variant = completionVariant(kind, verification);
  const reportedSummary = normalizedText(completion?.reportedSummary);
  const blockers = stringList(completion?.blockers);
  const staleReasons = stringList(completion?.staleReasons);

  return (
    <div
      role="group"
      aria-label="Completion assessment"
      className="space-y-2 rounded-md border border-line bg-white/[0.02] p-2.5"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-2xs text-ink-subtle">Completion</span>
        <Badge variant={variant}>{label}</Badge>
        {completion ? (
          <span className="text-2xs text-ink-subtle">
            run v{completion.runVersion} · checkpoint #{completion.checkpointSeq}
          </span>
        ) : null}
      </div>

      <div>
        <p className="text-2xs text-ink-subtle">Model-reported summary</p>
        <p className="whitespace-pre-wrap break-words text-2xs leading-4 text-ink-muted">
          {reportedSummary ?? "No model-reported summary recorded."}
        </p>
      </div>

      {completion ? (
        <>
          <div>
            <p className="text-2xs text-ink-subtle">Observed execution</p>
            <p className="break-words text-2xs leading-4 text-ink-muted">
              {executionSummaryText(completion.executionSummary)}
            </p>
          </div>
          <p className="text-2xs text-ink-subtle">
            Assessed at {formatTimestamp(completion.assessedAt)}
          </p>
          {blockers.length > 0 ? (
            <div>
              <p className="text-2xs text-ink-subtle">Blockers</p>
              <ul
                className="list-disc space-y-0.5 pl-4 text-2xs leading-4 text-warning"
                aria-label="Completion blockers"
              >
                {blockers.map((blocker) => (
                  <li key={blocker}>{blocker}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {staleReasons.length > 0 ? (
            <div>
              <p className="text-2xs text-ink-subtle">Completion stale reasons</p>
              <ul
                className="list-disc space-y-0.5 pl-4 text-2xs leading-4 text-warning"
                aria-label="Completion stale reasons"
              >
                {staleReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : (
        <p className="text-2xs text-ink-subtle">No completion assessment recorded yet.</p>
      )}
    </div>
  );
}

function VerificationReceiptDetails({
  receipt,
}: {
  receipt: VerificationReceipt;
}) {
  const executionMeta = receiptExecutionMeta(receipt);
  const exitMeta = exitCodeMeta(receipt);
  const parser = receipt.parser;
  const evidenceSafe = receiptHasGreenEligibleEvidence(receipt);

  return (
    <div className="space-y-2">
      <div>
        <p className="text-2xs text-ink-subtle">Command</p>
        <p className="break-all font-mono text-2xs text-foreground">
          {normalizedText(receipt.commandDisplay) ?? "(command unavailable)"}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={executionMeta.variant}>{executionMeta.label}</Badge>
        <Badge variant={exitMeta.variant}>{exitMeta.label}</Badge>
        <Badge variant={receipt.terminationConfirmed ? "neutral" : "warning"}>
          {receipt.terminationConfirmed ? "termination confirmed" : "termination not confirmed"}
        </Badge>
        {receipt.timedOut ? <Badge variant="warning">Timed out</Badge> : null}
        {receipt.cancelled ? <Badge variant="neutral">Cancelled</Badge> : null}
        {receipt.executionState === "unknown" || receipt.evidenceKind === "unknown" ? (
          <Badge variant="warning">Outcome unknown</Badge>
        ) : null}
        <Badge variant="neutral">{receipt.kind}</Badge>
        {receipt.kindConfidence === "low" ? (
          <Badge variant="warning">kind confidence low</Badge>
        ) : null}
      </div>

      <p className="break-words text-2xs text-ink-subtle">
        timeout {receipt.timeoutSeconds}s · cwd {normalizedText(receipt.cwdRelative) ?? "."} ·
        fingerprint {receipt.fingerprintCoverage}
      </p>
      <p className="break-words text-2xs text-ink-subtle">
        started {formatTimestamp(receipt.startedAt)} · finished {formatTimestamp(receipt.finishedAt)}
        {receipt.durationMs !== null && receipt.durationMs !== undefined
          ? ` · ${receipt.durationMs} ms`
          : ""}
      </p>

      {parser ? (
        <CommandTestSummary
          summary={testSummaryFromParser(parser)}
          framework={parser.framework}
          confidence={parser.confidence}
          parserVersion={parser.parserVersion}
          truncatedInput={parser.truncatedInput}
          evidenceSafe={evidenceSafe}
        />
      ) : null}

      <BoundedOutputPreviews receipt={receipt} />
    </div>
  );
}

function VerificationHistoryItem({ receipt }: { receipt: VerificationReceipt }) {
  const executionMeta = receiptExecutionMeta(receipt);
  const exitMeta = exitCodeMeta(receipt);
  const staleReasons = stringList(receipt.staleReasons);

  return (
    <li className="space-y-1 rounded-md border border-line bg-white/[0.02] p-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <ReceiptFreshnessBadge receipt={receipt} />
        <ReceiptEvidenceBadge receipt={receipt} />
        <Badge variant={executionMeta.variant}>{executionMeta.label}</Badge>
        <Badge variant={exitMeta.variant}>{exitMeta.label}</Badge>
      </div>
      <p className="break-all font-mono text-2xs text-ink-muted">
        {normalizedText(receipt.commandDisplay) ?? "(command unavailable)"}
      </p>
      <p className="break-all text-2xs text-ink-subtle">
        command {receipt.commandId} · attempt {receipt.executionAttemptId ?? "none"} · checkpoint #
        {receipt.checkpointSeq} · turn {receipt.modelTurnIndex}
      </p>
      <p className="break-all text-2xs text-ink-subtle">
        started {formatTimestamp(receipt.startedAt)} · finished {formatTimestamp(receipt.finishedAt)}
        {receipt.durationMs !== null && receipt.durationMs !== undefined
          ? ` · ${receipt.durationMs} ms`
          : ""}
      </p>
      {staleReasons.length > 0 ? (
        <p className="break-words text-2xs text-warning">
          Stale reasons: {staleReasons.join("; ")}
        </p>
      ) : null}
    </li>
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

export function DurableVerificationSection({
  timeline = null,
  completion,
  verification,
  isLoading = false,
  errorMessage = null,
  commandsHref = COMMANDS_SECTION_HREF,
}: DurableVerificationSectionProps) {
  const headingId = useId();
  const effectiveCompletion = completion !== undefined ? completion : (timeline?.completion ?? null);
  const effectiveVerificationInput =
    verification !== undefined ? verification : (timeline?.verification ?? null);
  const effectiveVerification: VerificationSummary = effectiveVerificationInput ?? {
    status: "none",
    receipts: [],
    currentReceipt: null,
    staleReasons: [],
  };
  const currentReceipt = effectiveVerification.currentReceipt ?? null;
  const statusMeta = verificationStatusMeta(effectiveVerification.status, currentReceipt);
  const allStaleReasons = mergeReasons(effectiveVerification.staleReasons, currentReceipt?.staleReasons);
  const sortedReceipts = useMemo(
    () => sortReceiptsLatestFirst(effectiveVerification.receipts ?? []),
    [effectiveVerification.receipts],
  );
  const boundedReceipts = sortedReceipts.slice(0, MAX_HISTORY_RECEIPTS);

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-2 rounded-lg border border-line bg-white/[0.02] p-3"
    >
      <h3
        id={headingId}
        className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle"
      >
        <ShieldCheck className="size-3.5" aria-hidden="true" />
        Verification
      </h3>

      {errorMessage ? (
        <p className="text-2xs text-danger" role="alert">
          {errorMessage}
        </p>
      ) : null}

      {isLoading && !effectiveCompletion && !effectiveVerificationInput ? (
        <p className="text-2xs text-ink-subtle">Loading verification summary…</p>
      ) : (
        <>
          <CompletionAssessmentGroup
            completion={effectiveCompletion}
            verification={effectiveVerificationInput}
          />

          <div
            role="group"
            aria-label="Current verification"
            className="space-y-2 rounded-md border border-line bg-white/[0.02] p-2.5"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-2xs text-ink-subtle">Verification status</span>
              <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              {currentReceipt ? (
                <>
                  <ReceiptFreshnessBadge
                    receipt={currentReceipt}
                    extraStaleReasons={effectiveVerification.staleReasons}
                  />
                  <ReceiptEvidenceBadge receipt={currentReceipt} />
                </>
              ) : null}
            </div>

            {allStaleReasons.length > 0 || effectiveVerification.status === "stale" ? (
              <div className="rounded-md border border-warning/25 bg-warning/[0.05] p-2">
                <p className="text-2xs leading-4 text-warning">
                  Stale evidence — results may not reflect the current workspace.
                </p>
                {allStaleReasons.length > 0 ? (
                  <ul
                    className="mt-1 list-disc space-y-0.5 pl-4 text-2xs leading-4 text-warning"
                    aria-label="Stale reasons"
                  >
                    {allStaleReasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {currentReceipt ? (
              <VerificationReceiptDetails receipt={currentReceipt} />
            ) : (
              <p className="text-2xs text-ink-subtle">
                No current verification receipt is available.
              </p>
            )}

            <div>
              <a
                href={commandsHref}
                className="inline-flex items-center rounded-sm text-2xs font-medium text-foreground underline decoration-line-strong underline-offset-2 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                View in Commands
              </a>
            </div>
          </div>

          <details className="rounded-md border border-line bg-white/[0.02] p-2.5">
            <summary className="flex cursor-pointer items-center gap-1.5 rounded-sm text-2xs font-medium text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
              <ListChecks className="size-3.5" aria-hidden="true" />
              <span>Verification history</span>
              <span className="text-ink-subtle">({sortedReceipts.length})</span>
            </summary>
            <div className="mt-2 space-y-2">
              {boundedReceipts.length === 0 ? (
                <p className="text-2xs text-ink-subtle">No verification receipts recorded yet.</p>
              ) : (
                <>
                  {sortedReceipts.length > boundedReceipts.length ? (
                    <p className="text-2xs text-ink-subtle">
                      Showing latest {boundedReceipts.length} of {sortedReceipts.length} receipts.
                    </p>
                  ) : null}
                  <ol aria-label="Verification history receipts" className="space-y-1.5">
                    {boundedReceipts.map((receipt, index) => (
                      <VerificationHistoryItem
                        key={`${receipt.commandId}-${receipt.executionAttemptId ?? "attempt"}-${receipt.checkpointSeq}-${receiptTimestamp(receipt)}-${index}`}
                        receipt={receipt}
                      />
                    ))}
                  </ol>
                </>
              )}
            </div>
          </details>
        </>
      )}
    </section>
  );
}
