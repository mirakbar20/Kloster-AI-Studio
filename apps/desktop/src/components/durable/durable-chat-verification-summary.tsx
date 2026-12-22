/* eslint-disable react-refresh/only-export-components */
import { ListChecks, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  CompletionAssessment,
  DurableCompletionKind,
  DurableEvidenceKind,
  DurableVerificationStatus,
  ParsedTestSummary,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

type BadgeVariant = "neutral" | "accent" | "success" | "warning" | "danger";

const MAX_FAILURE_NAMES = 3;
const MAX_FAILURE_TAIL_CHARS = 220;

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

function normalizedText(value: string | null | undefined): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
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

export function sortReceiptsLatestFirst(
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

export function latestReceipt(
  verification: VerificationSummary | null | undefined,
): VerificationReceipt | null {
  if (!verification) {
    return null;
  }

  if (verification.currentReceipt) {
    return verification.currentReceipt;
  }

  const receipts = Array.isArray(verification.receipts) ? verification.receipts : [];
  return sortReceiptsLatestFirst(receipts)[0] ?? null;
}

export function isQualifyingVerificationKind(kind: string, confidence: string): boolean {
  return (
    (kind === "test" || kind === "build" || kind === "lint" || kind === "typecheck") &&
    confidence !== "low"
  );
}

export function receiptHasGreenEligibleEvidence(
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

export function latestQualifyingReceipt(
  verification: VerificationSummary | null | undefined,
): VerificationReceipt | null {
  if (!verification) {
    return null;
  }

  const receipts = Array.isArray(verification.receipts) ? verification.receipts : [];
  const qualifying = receipts.filter((receipt) =>
    isQualifyingVerificationKind(receipt.kind, receipt.kindConfidence),
  );

  if (qualifying.length > 0) {
    return sortReceiptsLatestFirst(qualifying)[0] ?? null;
  }

  const current = verification.currentReceipt;
  if (current && isQualifyingVerificationKind(current.kind, current.kindConfidence)) {
    return current;
  }

  return null;
}

export function verificationSafelyPassed(
  verification: VerificationSummary | null | undefined,
): boolean {
  if (!verification || verification.status !== "passed") {
    return false;
  }

  if (stringList(verification.staleReasons).length > 0) {
    return false;
  }

  const receipt = latestQualifyingReceipt(verification);
  return Boolean(receipt && receiptHasGreenEligibleEvidence(receipt));
}

export interface CompletionPresentation {
  kind: DurableCompletionKind;
  label: string;
  variant: BadgeVariant;
  scopeNote: string;
}

function verifiedCheckCount(
  completion: CompletionAssessment | null | undefined,
  verification: VerificationSummary | null | undefined,
): number {
  const receipts = Array.isArray(verification?.receipts) ? verification.receipts : [];
  const safeReceipts = receipts.filter(
    (receipt) =>
      isQualifyingVerificationKind(receipt.kind, receipt.kindConfidence) &&
      receiptHasGreenEligibleEvidence(receipt),
  ).length;
  const results = Array.isArray(completion?.verificationResults)
    ? completion.verificationResults
    : [];
  const freshResults = results.filter(
    (result) =>
      isQualifyingVerificationKind(result.kind, result.kindConfidence) &&
      result.freshness === "fresh" &&
      result.executionState === "succeeded" &&
      result.exitCode === 0 &&
      result.evidenceKind === "observed_exit",
  ).length;

  return Math.max(1, safeReceipts, freshResults);
}

export function completionPresentation(
  completion: CompletionAssessment | null | undefined,
  verification: VerificationSummary | null | undefined,
): CompletionPresentation {
  let kind: DurableCompletionKind = completion?.kind ?? "unverified";

  if (kind === "verification_confirmed" && !verificationSafelyPassed(verification)) {
    kind = verification?.status === "failed" ? "unverified" : "partially_verified";
  }

  switch (kind) {
    case "verification_confirmed": {
      const count = verifiedCheckCount(completion, verification);
      return {
        kind,
        label: "Run completed · Verification passed",
        variant: "success",
        scopeNote: `Verification passed · ${count} ${count === 1 ? "check" : "checks"} · Scope is limited to recorded checks; other behavior is not verified.`,
      };
    }
    case "partially_verified":
      return {
        kind,
        label: "Run completed · Partially verified",
        variant: "warning",
        scopeNote: "Some evidence exists, but verification is incomplete or no longer current.",
      };
    case "execution_confirmed":
      return {
        kind,
        label: "Run completed · Execution confirmed",
        variant: "neutral",
        scopeNote:
          "Changes were executed, but no recorded verification check confirms the outcome.",
      };
    case "unverified":
    default:
      return {
        kind: "unverified",
        label: "Run completed · Unverified",
        variant: "neutral",
        scopeNote: "No observed verification evidence confirms the run's outcome.",
      };
  }
}

export function verificationStatusMeta(
  status: DurableVerificationStatus,
  safelyPassed: boolean,
): { label: string; variant: BadgeVariant } {
  switch (status) {
    case "passed":
      return safelyPassed
        ? { label: "Passed", variant: "success" }
        : { label: "Unverified", variant: "warning" };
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

export function evidenceLabel(evidenceKind: DurableEvidenceKind): string {
  switch (evidenceKind) {
    case "observed_exit":
      return "Observed exit code";
    case "user_attested":
      return "User-attested — no observed exit code";
    case "timed_out":
      return "Timed out — no completed exit code";
    case "cancelled":
      return "Cancelled — no completed exit";
    case "unknown":
    default:
      return "Unknown outcome — exit status not observed";
  }
}

function evidenceVariant(evidenceKind: DurableEvidenceKind): BadgeVariant {
  switch (evidenceKind) {
    case "observed_exit":
      return "neutral";
    case "cancelled":
      return "neutral";
    case "user_attested":
    case "timed_out":
    case "unknown":
    default:
      return "warning";
  }
}

function executionMeta(receipt: VerificationReceipt): {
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

function exitMeta(receipt: VerificationReceipt): {
  label: string;
  variant: BadgeVariant;
} | null {
  if (receipt.evidenceKind !== "observed_exit") {
    return null;
  }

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

export function describeStaleReason(reason: string): string {
  switch (reason) {
    case "user_attested":
      return "User-attested outcome (no observed exit code)";
    case "timed_out":
      return "Command timed out";
    case "cancelled":
      return "Command was cancelled";
    case "outcome_unknown":
      return "Command outcome is unknown";
    case "evidence_unavailable":
      return "Observed evidence is unavailable";
    case "termination_unconfirmed":
      return "Process termination was not confirmed";
    case "execution_not_successful":
      return "Command did not exit successfully";
    case "non_verification_command":
      return "Command was not recognized as verification";
    case "fingerprint_unavailable":
      return "Workspace fingerprint is unavailable";
    case "mutation_during_verification":
      return "Workspace changed during verification";
    case "mutation_after_verification":
      return "Workspace changed after verification";
    case "workspace_changed_since_verification":
      return "Workspace changed since verification";
    default:
      return reason;
  }
}

export function describeBlocker(blocker: string): string {
  switch (blocker) {
    case "pending_file_operations":
      return "Pending file operations remain";
    case "active_file_operations":
      return "File operations are still active";
    case "unknown_file_operations":
      return "File operation outcomes are unknown";
    case "failed_file_operations":
      return "File operations failed";
    case "pending_commands":
      return "Commands are still awaiting approval";
    case "active_commands":
      return "Commands are still active";
    case "failed_commands":
      return "A command failed";
    case "timed_out_commands":
      return "A command timed out";
    case "cancelled_commands":
      return "A command was cancelled";
    case "unknown_commands":
      return "A command outcome is unknown";
    case "user_attested_evidence":
      return "Only user-attested evidence exists";
    case "stale_verification":
      return "Verification evidence is stale";
    case "later_failed_or_stale_verification":
      return "A later check failed or became stale";
    case "fingerprint_unavailable":
      return "Workspace fingerprint is unavailable";
    default:
      return blocker;
  }
}

function failureTailText(receipt: VerificationReceipt): string | null {
  const source = normalizedText(receipt.stderrTail) ?? normalizedText(receipt.stdoutTail);
  if (!source) {
    return null;
  }

  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) {
    return null;
  }

  const tail = lines.slice(-2).join(" / ");
  return tail.length > MAX_FAILURE_TAIL_CHARS
    ? `…${tail.slice(-MAX_FAILURE_TAIL_CHARS)}`
    : tail;
}

function parserHasFailure(receipt: VerificationReceipt | null): boolean {
  if (!receipt) {
    return false;
  }

  return (
    receipt.executionState === "failed" ||
    (receipt.parser !== null && receipt.parser !== undefined && receipt.parser.failed > 0) ||
    (receipt.evidenceKind === "observed_exit" &&
      receipt.exitCode !== null &&
      receipt.exitCode !== undefined &&
      receipt.exitCode !== 0)
  );
}

function reviewCtaLabel(
  status: DurableVerificationStatus,
  receipt: VerificationReceipt | null,
): string {
  if (status === "failed" || parserHasFailure(receipt)) {
    return "Review failed check";
  }

  return "Review verification";
}

function ParserResult({
  parser,
  greenEligible,
}: {
  parser: ParsedTestSummary;
  greenEligible: boolean;
}) {
  const passedPositive =
    greenEligible &&
    parser.passed > 0 &&
    parser.failed === 0 &&
    !parser.truncatedInput &&
    parser.confidence !== "low";
  const failures = Array.isArray(parser.failureNames) ? parser.failureNames : [];

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-2xs text-ink-subtle">Latest result</span>
        <Badge variant={passedPositive ? "success" : "neutral"}>{parser.passed} passed</Badge>
        {parser.failed > 0 ? <Badge variant="danger">{parser.failed} failed</Badge> : null}
        {parser.ignored > 0 ? <Badge variant="neutral">{parser.ignored} ignored</Badge> : null}
        {parser.skipped > 0 ? <Badge variant="warning">{parser.skipped} skipped</Badge> : null}
        <Badge variant={parser.confidence === "low" ? "warning" : "neutral"}>
          {parser.confidence} confidence
        </Badge>
        {parser.framework ? <Badge variant="neutral">{parser.framework}</Badge> : null}
      </div>
      {parser.truncatedInput ? (
        <p className="text-2xs leading-4 text-warning">
          Parser input was truncated — parsed test counts may be incomplete.
        </p>
      ) : (
        <p className="text-2xs leading-4 text-ink-subtle">
          Parsed from bounded command output ({parser.parserVersion}).
        </p>
      )}
      {failures.length > 0 ? (
        <div>
          <p className="text-2xs text-ink-subtle">Failed tests</p>
          <ul aria-label="Failed test names" className="mt-0.5 space-y-0.5">
            {failures.slice(0, MAX_FAILURE_NAMES).map((failure) => (
              <li
                key={failure}
                className="break-all font-mono text-2xs leading-4 text-danger"
              >
                {failure}
              </li>
            ))}
          </ul>
          {failures.length > MAX_FAILURE_NAMES ? (
            <p className="mt-0.5 text-2xs text-ink-subtle">
              +{failures.length - MAX_FAILURE_NAMES} more failures
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export interface DurableChatVerificationSummaryProps {
  completion?: CompletionAssessment | null;
  verification?: VerificationSummary | null;
  timelineAvailable?: boolean;
  isLoading?: boolean;
  onReview?: () => void;
}

export function DurableChatVerificationSummary({
  completion = null,
  verification = null,
  timelineAvailable = true,
  isLoading = false,
  onReview,
}: DurableChatVerificationSummaryProps) {
  if (isLoading && !verification && !completion) {
    return (
      <section
        aria-label="Run verification summary"
        aria-busy={true}
        className="rounded-md border border-line bg-white/[0.02] p-2.5"
      >
        <h3 className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          Verification
        </h3>
        <p role="status" className="mt-1 text-2xs leading-4 text-ink-subtle">
          Loading verification summary…
        </p>
      </section>
    );
  }

  const unavailable = !timelineAvailable && !verification && !completion;
  const effectiveStatus: DurableVerificationStatus = unavailable
    ? "unverified"
    : (verification?.status ?? "none");
  const safelyPassed = !unavailable && verificationSafelyPassed(verification);
  const statusMeta = verificationStatusMeta(effectiveStatus, safelyPassed);
  const receipt = unavailable ? null : latestReceipt(verification);
  const receipts = Array.isArray(verification?.receipts) ? verification.receipts : [];
  const checkCount = receipts.length > 0 ? receipts.length : receipt ? 1 : 0;
  const checkCountLabel =
    checkCount === 0
      ? "No checks recorded"
      : `${checkCount} ${checkCount === 1 ? "check" : "checks"}`;
  const commandDisplay = normalizedText(receipt?.commandDisplay) ?? null;
  const completionBlockers = stringList(completion?.blockers);
  const completionMeta =
    completion && !unavailable ? completionPresentation(completion, verification) : null;
  const completionScopeNote =
    completionMeta &&
    (completionMeta.kind === "verification_confirmed" ||
      completionMeta.kind === "execution_confirmed")
      ? completionMeta.scopeNote
      : null;
  const rawStaleReasons = uniqueStrings([
    ...stringList(completion?.staleReasons),
    ...stringList(verification?.staleReasons),
    ...stringList(receipt?.staleReasons),
  ]).filter((reason) => reason !== "user_attested");
  const hasStaleWorkspaceReason = rawStaleReasons.some(
    (reason) =>
      reason === "workspace_changed_since_verification" ||
      reason === "mutation_during_verification" ||
      reason === "mutation_after_verification",
  );
  const isStale =
    !unavailable &&
    (effectiveStatus === "stale" || receipt?.freshness === "stale" || hasStaleWorkspaceReason);
  const freshnessUnknown =
    !unavailable &&
    !isStale &&
    effectiveStatus !== "failed" &&
    receipt !== null &&
    receipt.freshness === "unknown" &&
    receipt.evidenceKind === "observed_exit";
  const truncatedOutput = Boolean(
    receipt && (receipt.stdoutTruncated || receipt.stderrTruncated || receipt.omittedOutput),
  );
  const execution = receipt ? executionMeta(receipt) : null;
  const exit = receipt ? exitMeta(receipt) : null;
  const parser = receipt?.parser ?? null;
  const showFailureTail =
    receipt !== null && (parserHasFailure(receipt) || receipt.timedOut || receipt.executionState === "failed");
  const tail = showFailureTail && receipt ? failureTailText(receipt) : null;
  const notices: Array<{ tone: "danger" | "warning" | "neutral"; message: string }> = [];

  if (unavailable) {
    notices.push({
      tone: "warning",
      message: "Verification details are unavailable for this run.",
    });
  } else if (effectiveStatus === "none") {
    notices.push({
      tone: "neutral",
      message: "No verification recorded for this run.",
    });
  } else if (effectiveStatus === "failed") {
    notices.push({
      tone: "danger",
      message: "Verification failed — at least one recorded check did not pass.",
    });
  } else if (effectiveStatus === "unverified") {
    notices.push({
      tone: "warning",
      message: "Verification is unverified — no observed passing check confirms this run.",
    });
  } else if (effectiveStatus === "partial") {
    notices.push({
      tone: "warning",
      message: "Partially verified — some recorded checks did not pass or are no longer current.",
    });
  } else if (effectiveStatus === "passed" && !safelyPassed) {
    notices.push({
      tone: "warning",
      message: "Verification evidence is incomplete — not treated as passed.",
    });
  }

  if (completionScopeNote && !isStale && effectiveStatus !== "failed") {
    notices.push({ tone: "neutral", message: completionScopeNote });
  }

  const ctaLabel = reviewCtaLabel(effectiveStatus, receipt);

  return (
    <section
      aria-label="Run verification summary"
      aria-busy={isLoading ? true : undefined}
      className="space-y-2 rounded-md border border-line bg-white/[0.02] p-2.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Verification
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            <span className="text-2xs text-ink-subtle">{checkCountLabel}</span>
            {commandDisplay ? (
              <code className="break-all font-mono text-2xs text-foreground">
                {commandDisplay}
              </code>
            ) : null}
          </div>
        </div>
        {onReview ? (
          <Button variant="secondary" size="sm" onClick={onReview}>
            {ctaLabel}
          </Button>
        ) : null}
      </div>

      {receipt && !unavailable ? (
        <div role="group" aria-label="Latest verification result" className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {execution ? <Badge variant={execution.variant}>{execution.label}</Badge> : null}
            {exit ? <Badge variant={exit.variant}>{exit.label}</Badge> : null}
            {receipt.timedOut ? <Badge variant="warning">Timed out</Badge> : null}
            {receipt.cancelled ? <Badge variant="neutral">Cancelled</Badge> : null}
            <Badge variant={evidenceVariant(receipt.evidenceKind)}>
              {evidenceLabel(receipt.evidenceKind)}
            </Badge>
            {receipt.terminationConfirmed ? null : (
              <Badge variant="warning">termination not confirmed</Badge>
            )}
          </div>
          <p className="break-words text-2xs text-ink-subtle">
            timeout {receipt.timeoutSeconds}s
            {normalizedText(receipt.cwdRelative) ? ` · cwd ${receipt.cwdRelative}` : ""}
            {" · fingerprint "}
            {receipt.fingerprintCoverage}
          </p>

          {parser ? <ParserResult parser={parser} greenEligible={safelyPassed} /> : null}

          {truncatedOutput ? (
            <div className="space-y-0.5 rounded-md border border-warning/25 bg-warning/[0.05] px-2 py-1.5">
              <p className="text-2xs leading-4 text-warning">
                Output was truncated — omitted content is not shown in this summary.
              </p>
              {receipt.omittedOutput ? (
                <p className="text-2xs leading-4 text-warning">
                  Some output was omitted from the bounded preview.
                </p>
              ) : null}
            </div>
          ) : null}

          {tail ? (
            <p className="break-all rounded-md border border-danger/20 bg-danger/[0.04] px-2 py-1.5 font-mono text-2xs leading-4 text-danger">
              <span className="font-sans text-ink-subtle">Failure tail: </span>
              {tail}
            </p>
          ) : null}
        </div>
      ) : null}

      {isStale || freshnessUnknown ? (
        <div
          role="status"
          className="space-y-1 rounded-md border border-warning/25 bg-warning/[0.05] px-2 py-1.5 text-2xs leading-4 text-warning"
        >
          <p className="font-medium">
            {isStale
              ? "Stale evidence — re-verification required."
              : "Verification freshness unknown — re-verification may be required."}
          </p>
          {rawStaleReasons.length > 0 ? (
            <ul aria-label="Verification stale reasons" className="list-disc space-y-0.5 pl-4">
              {rawStaleReasons.map((reason) => (
                <li key={reason}>{describeStaleReason(reason)}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {notices.length > 0 ? (
        <div role="status" className="space-y-1 text-2xs leading-4">
          {notices.map((notice) => (
            <p
              key={notice.message}
              className={cn(
                notice.tone === "danger"
                  ? "rounded-md border border-danger/25 bg-danger/[0.05] px-2 py-1.5 text-danger"
                  : notice.tone === "warning"
                    ? "rounded-md border border-warning/25 bg-warning/[0.05] px-2 py-1.5 text-warning"
                    : "text-ink-muted",
              )}
            >
              {notice.message}
            </p>
          ))}
        </div>
      ) : null}

      {completionBlockers.length > 0 ? (
        <div className="space-y-1">
          <p className="flex items-center gap-1 text-2xs text-ink-subtle">
            <ListChecks className="size-3" aria-hidden="true" />
            Completion blockers
          </p>
          <ul
            aria-label="Chat completion blockers"
            className="list-disc space-y-0.5 pl-4 text-2xs leading-4 text-warning"
          >
            {completionBlockers.map((blocker) => (
              <li key={blocker}>{describeBlocker(blocker)}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
