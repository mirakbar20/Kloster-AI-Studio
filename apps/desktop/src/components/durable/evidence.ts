import { getMessages } from "@/i18n";
import { labelFor } from "@/i18n/label";
import type { TestSummary } from "@/lib/test-summary";
import type {
  CompletionAssessment,
  DurableCompletionKind,
  DurableVerificationStatus,
  ParsedTestSummary,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

export type EvidenceTone = "neutral" | "success" | "warning" | "danger";

export function stringList(values: readonly string[] | null | undefined): string[] {
  if (!Array.isArray(values)) {
    return [];
  }

  return values.filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
}

export function uniqueStrings(values: readonly string[]): string[] {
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

export function receiptTimestamp(receipt: VerificationReceipt): number {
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
  note: string;
  variant: EvidenceTone;
}

const COMPLETION_TONE: Record<DurableCompletionKind, EvidenceTone> = {
  verification_confirmed: "success",
  partially_verified: "warning",
  execution_confirmed: "neutral",
  unverified: "neutral",
};

/** How a finished task may be described. It never claims more than the saved evidence shows. */
export function completionPresentation(
  completion: CompletionAssessment | null | undefined,
  verification: VerificationSummary | null | undefined,
): CompletionPresentation {
  let kind: DurableCompletionKind =
    completion && Object.hasOwn(COMPLETION_TONE, completion.kind) ? completion.kind : "unverified";

  if (kind === "verification_confirmed" && !verificationSafelyPassed(verification)) {
    kind = verification?.status === "failed" ? "unverified" : "partially_verified";
  }

  return { kind, variant: COMPLETION_TONE[kind], ...getMessages().workflow.completion[kind] };
}

export function verificationStatusMeta(
  status: DurableVerificationStatus,
  safelyPassed: boolean,
): { label: string; variant: EvidenceTone } {
  const labels = getMessages().workflow.checks.status;

  switch (status) {
    case "passed":
      return safelyPassed
        ? { label: labels.passed, variant: "success" }
        : { label: labels.unverified, variant: "warning" };
    case "failed":
      return { label: labels.failed, variant: "danger" };
    case "stale":
    case "partial":
    case "unverified":
      return { label: labels[status], variant: "warning" };
    default:
      return { label: labels.none, variant: "neutral" };
  }
}

/** What the command did, with its exit code when Kloster saw one. */
export function receiptResult(receipt: VerificationReceipt): {
  label: string;
  variant: EvidenceTone;
} {
  const { run, workflow } = getMessages();
  const exit =
    receipt.exitCode === null || receipt.exitCode === undefined
      ? ""
      : `, ${run.exitCode(receipt.exitCode)}`;
  const label = `${labelFor(workflow.execution, receipt.executionState)}${exit}`;

  switch (receipt.executionState) {
    case "succeeded":
      return { label, variant: receiptHasGreenEligibleEvidence(receipt) ? "success" : "neutral" };
    case "failed":
    case "timed_out":
      return { label, variant: "danger" };
    case "unknown":
      return { label, variant: "warning" };
    default:
      return { label, variant: "neutral" };
  }
}

export function receiptFailed(receipt: VerificationReceipt): boolean {
  return (
    receipt.executionState === "failed" ||
    receipt.timedOut ||
    (receipt.parser?.failed ?? 0) > 0 ||
    (receipt.evidenceKind === "observed_exit" &&
      receipt.exitCode !== null &&
      receipt.exitCode !== undefined &&
      receipt.exitCode !== 0)
  );
}

export function describeStaleReasons(...groups: Array<readonly string[] | null | undefined>) {
  const labels = getMessages().workflow.checks.staleReasons;
  return uniqueStrings(
    uniqueStrings(groups.flatMap(stringList)).map((reason) => labelFor(labels, reason)),
  );
}

export function describeBlockers(blockers: readonly string[] | null | undefined): string[] {
  const labels = getMessages().workflow.checks.blockers;
  return uniqueStrings(stringList(blockers).map((blocker) => labelFor(labels, blocker)));
}

export function parserTestSummary(parser: ParsedTestSummary): TestSummary {
  return {
    passed: parser.passed,
    failed: parser.failed,
    ignored: parser.ignored,
    skipped: parser.skipped,
    failures: parser.failureNames ?? [],
  };
}
