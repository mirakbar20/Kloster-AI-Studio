import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Bot,
  Check,
  FileDiff,
  ListChecks,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  Terminal,
  X,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { DiffPreview } from "@/components/changes/diff-viewer";
import { CommandReview } from "@/components/commands/command-review";
import {
  CommandTestSummary,
  DURABLE_COMMANDS_SECTION_ID,
  DurableVerificationSection,
  ReceiptEvidenceBadge,
  ReceiptFreshnessBadge,
  TextPreview,
} from "@/components/durable/durable-verification-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useDurableRunTimeline } from "@/hooks/use-durable-run-timeline";
import {
  invalidateDurableWorkflow,
  useDurableCommandDetail,
  useDurableOperationDetail,
  useDurableRuns,
  useDurableRunWorkflow,
} from "@/hooks/use-durable-workflow";
import { parseTestSummary } from "@/lib/test-summary";
import { formatCommandLine, toVisibleText } from "@/lib/command-display";
import { cn } from "@/lib/utils";
import {
  acknowledgeDurableCommandUnknown,
  approveDurableCommand,
  approveDurableOperation,
  cancelAgentRun,
  cancelDurableCommand,
  cancelDurableOperation,
  executeDurableCommand,
  executeDurableOperation,
  reconcileUnknownFileOperation,
  recoverAgentRun,
  rejectDurableCommand,
  rejectDurableOperation,
  verifyDurableCommandUnknown,
} from "@/services/durable-agent";
import { resumeDurableProjectAgent } from "@/services/durable-runner";
import { isDesktopRuntime, toErrorMessage } from "@/services/tauri";
import type {
  DurableAgentRun,
  DurableCommandSummary,
  DurableOperationDetail,
  DurableOperationExecutionResult,
  DurableOperationSummary,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

export type DurableWorkflowResumeResult = Awaited<ReturnType<typeof resumeDurableProjectAgent>>;

export interface DurableWorkflowPanelProps {
  chatId: string | null;
  onResumed?: (result: DurableWorkflowResumeResult) => void;
}

type VerificationOutcome = "completed" | "not_applied" | "partial" | "unresolved";
type BadgeVariant = "neutral" | "accent" | "success" | "warning" | "danger" | "outline" | "planned";

const TERMINAL_RUN_STATUSES = new Set<string>(["completed", "failed", "cancelled"]);
const RUNNING_EXECUTION_STATES = new Set<string>([
  "claimed",
  "applying_or_starting",
  "starting",
  "running",
]);

const COMMAND_DISCLOSURE =
  "Commands run with the project directory and a sanitized environment. They are not sandboxed and may access files and network beyond the project. Approval opens a system confirmation and does not mean the command has run. No command is executed until you approve and execute it.";

const UNKNOWN_COMMAND_WARNING =
  "Outcome unknown — the process may have run; exit status is not known. Approval/acknowledgment does not prove success or failure and the command will not be retried automatically.";

const CANCEL_RUN_DISCLOSURE =
  "Cancels the agent run and unstarted approved file operations. It does not stop an already-running command; use Cancel execution in Commands.";

const COMMAND_CANCEL_RUNNING_HINT =
  "This stops the running command separately from cancelling the agent run. Cancellation is confirmed only when the command reaches a cancelled state; otherwise the outcome may remain unknown.";

const COMMAND_CANCEL_NOT_STARTED_HINT =
  "Cancels this approved command separately from cancelling the agent run.";

const MAX_INLINE_DIFF_CHARS = 200_000;

function isPausedRunStatus(status: DurableAgentRun["status"]): boolean {
  return status === "awaiting_approval" || status === "awaiting_operation_results";
}

function canRecoverRun(run: DurableAgentRun): boolean {
  if (TERMINAL_RUN_STATUSES.has(run.status)) {
    return false;
  }

  if (run.status === "interrupted") {
    return true;
  }

  if (isPausedRunStatus(run.status)) {
    return false;
  }

  return !run.leaseExpiresAt || run.leaseExpiresAt <= Date.now();
}

function normalized(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Redacted one-line label for lists and history. Approval uses the exact command instead. */
function commandDisplayText(command: DurableCommandSummary): string {
  const display = command.displayCommand?.trim();

  return display ? toVisibleText(display) : formatCommandLine(command.program, command.arguments);
}

function isQualifyingVerificationKind(kind: string, confidence: string): boolean {
  return (
    (kind === "test" || kind === "build" || kind === "lint" || kind === "typecheck") &&
    confidence !== "low"
  );
}

function receiptGreenEligible(receipt: VerificationReceipt | null | undefined): boolean {
  if (!receipt) {
    return false;
  }

  if (receipt.evidenceKind !== "observed_exit" || receipt.executionState !== "succeeded") {
    return false;
  }

  if (!isQualifyingVerificationKind(receipt.kind, receipt.kindConfidence)) {
    return false;
  }

  if (receipt.exitCode !== 0 || receipt.timedOut || receipt.cancelled) {
    return false;
  }

  if (!receipt.terminationConfirmed || receipt.freshness !== "fresh") {
    return false;
  }

  if ((receipt.staleReasons ?? []).length > 0) {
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

function findCommandReceipt(
  verification: VerificationSummary | null,
  command: DurableCommandSummary | null,
): VerificationReceipt | null {
  if (!verification || !command) {
    return null;
  }

  if (verification.currentReceipt?.commandId === command.id) {
    return verification.currentReceipt;
  }

  const matching = (verification.receipts ?? []).filter(
    (receipt) => receipt.commandId === command.id,
  );

  if (matching.length === 0) {
    return null;
  }

  return (
    [...matching].sort((left, right) => {
      const leftTime = left.finishedAt ?? left.startedAt ?? 0;
      const rightTime = right.finishedAt ?? right.startedAt ?? 0;
      return rightTime - leftTime;
    })[0] ?? null
  );
}

function parserTestSummary(parser: NonNullable<VerificationReceipt["parser"]>) {
  return {
    passed: parser.passed,
    failed: parser.failed,
    ignored: parser.ignored,
    skipped: parser.skipped,
    failures: parser.failureNames ?? [],
  };
}

function formatErrorSummary(
  code: string | null | undefined,
  message: string | null | undefined,
): string | null {
  const messageText = normalized(message);
  const codeText = normalized(code);

  if (messageText && codeText) {
    return `${messageText} (${codeText})`;
  }

  return messageText ?? codeText;
}

function stringifyResult(result: unknown): string {
  if (typeof result === "string") {
    return result;
  }

  try {
    return JSON.stringify(result, null, 2) ?? String(result);
  } catch {
    return String(result);
  }
}

function countPhrase(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function recordedPlanSteps(run: DurableAgentRun): string[] {
  if (!Array.isArray(run.plan)) {
    return [];
  }

  return run.plan.filter(
    (step): step is string => typeof step === "string" && step.trim().length > 0,
  );
}

interface PendingWorkCounts {
  pendingApprovals: number;
  pendingExecutions: number;
  unresolved: number;
}

function collectPendingWorkCounts(
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
): PendingWorkCounts {
  let pendingApprovals = 0;
  let pendingExecutions = 0;
  let unresolved = 0;

  for (const operation of operations) {
    const kind = operationBlockKind(operation);

    if (kind === "pending") {
      pendingApprovals += 1;
    } else if (kind === "notExecuted") {
      pendingExecutions += 1;
    } else if (kind === "unknown") {
      unresolved += 1;
    }
  }

  for (const command of commands) {
    const kind = commandBlockKind(command);

    if (kind === "pending") {
      pendingApprovals += 1;
    } else if (kind === "notExecuted") {
      pendingExecutions += 1;
    } else if (
      kind === "unknownUnacknowledged" ||
      kind === "unknownVerificationRequired" ||
      kind === "unknownBlocked"
    ) {
      unresolved += 1;
    }
  }

  return { pendingApprovals, pendingExecutions, unresolved };
}

function canRenderOperationDiff(
  changeKind: string | null,
  detail: Pick<DurableOperationDetail, "baseContent" | "proposedContent">,
): boolean {
  const base = detail.baseContent;
  const proposed = detail.proposedContent;
  const baseAvailable = typeof base === "string";
  const proposedAvailable = typeof proposed === "string";

  if (changeKind === "create") {
    if (!proposedAvailable) {
      return false;
    }
  } else if (changeKind === "delete") {
    if (!baseAvailable) {
      return false;
    }
  } else if (!baseAvailable || !proposedAvailable) {
    return false;
  }

  const baseLength = baseAvailable ? base.length : 0;
  const proposedLength = proposedAvailable ? proposed.length : 0;

  return baseLength <= MAX_INLINE_DIFF_CHARS && proposedLength <= MAX_INLINE_DIFF_CHARS;
}

function runStatusVariant(status: DurableAgentRun["status"]): BadgeVariant {
  if (status === "completed") {
    return "success";
  }

  if (status === "failed") {
    return "danger";
  }

  if (
    status === "awaiting_approval" ||
    status === "awaiting_operation_results" ||
    status === "resuming" ||
    status === "interrupted"
  ) {
    return "warning";
  }

  if (status === "cancelled") {
    return "neutral";
  }

  return "accent";
}

function runStatusHint(status: DurableAgentRun["status"]): string | null {
  switch (status) {
    case "awaiting_approval":
      return "Waiting for approval";
    case "awaiting_operation_results":
      return "Paused — awaiting operation results";
    case "resuming":
      return "Resuming agent…";
    case "completed":
      return "Run completed.";
    case "failed":
      return "Run failed.";
    case "cancelled":
      return "Run cancelled.";
    case "interrupted":
      return "Run interrupted - explicit resume may be available.";
    default:
      return null;
  }
}

function runHasUnknownOutcome(run: DurableAgentRun): boolean {
  if (run.status === "interrupted") {
    return true;
  }

  return /unknown/i.test(run.error ?? "") || /unknown/i.test(run.errorCode ?? "");
}

function cancellationOutcomeNotice(status: DurableAgentRun["status"]): string {
  if (status === "cancelled") {
    return "Run cancelled.";
  }

  if (status === "completed" || status === "failed") {
    return `Run is already ${status}.`;
  }

  if (status === "awaiting_approval" || status === "awaiting_operation_results") {
    return `Cancellation could not be confirmed — run is paused (${status}).`;
  }

  return `Cancellation could not be confirmed — run is still ${status}.`;
}

function recoveryOutcomeNotice(status: DurableAgentRun["status"]): string {
  if (status === "interrupted") {
    return "Run state reconciled: interrupted — explicit resume may be available.";
  }

  return `Run state reconciled: ${status}.`;
}

function resumeStatusVariant(status: string): BadgeVariant {
  if (status === "completed") {
    return "success";
  }

  if (status === "failed") {
    return "danger";
  }

  if (status === "paused") {
    return "warning";
  }

  return "neutral";
}

function decisionVariant(state: string | null): BadgeVariant {
  switch (state) {
    case "pending":
      return "warning";
    case "approved":
      return "accent";
    case "rejected":
    case "cancelled":
      return "neutral";
    default:
      return "neutral";
  }
}

function executionVariant(state: string | null): BadgeVariant {
  switch (state) {
    case "succeeded":
      return "success";
    case "failed":
      return "danger";
    case "unknown":
      return "warning";
    case "claimed":
    case "applying_or_starting":
    case "starting":
    case "running":
      return "accent";
    default:
      return "neutral";
  }
}

function changeKindVariant(changeKind: string | null): BadgeVariant {
  if (changeKind === "create") {
    return "success";
  }

  if (changeKind === "delete") {
    return "danger";
  }

  if (changeKind === "modify") {
    return "accent";
  }

  return "neutral";
}

function verificationOutcomeVariant(outcome: string | null): BadgeVariant {
  switch (outcome) {
    case "completed":
    case "not_applied":
      return "neutral";
    case "partial":
      return "warning";
    case "unresolved":
      return "danger";
    default:
      return "neutral";
  }
}

function operationBlockKind(
  operation: DurableOperationSummary,
): "pending" | "notExecuted" | "running" | "unknown" | null {
  const decision = normalized(operation.decisionState);
  const execution = normalized(operation.executionState);

  if (decision === "pending") {
    return "pending";
  }

  if (decision !== "approved") {
    return null;
  }

  if (execution === "not_started") {
    return "notExecuted";
  }

  if (execution !== null && RUNNING_EXECUTION_STATES.has(execution)) {
    return "running";
  }

  if (execution === "unknown") {
    return "unknown";
  }

  return null;
}

type CommandBlockKind =
  | "pending"
  | "notExecuted"
  | "running"
  | "unknownUnacknowledged"
  | "unknownVerificationRequired"
  | "unknownBlocked";

function commandBlockKind(command: DurableCommandSummary): CommandBlockKind | null {
  const decision = normalized(command.decisionState);
  const execution = normalized(command.executionState);

  if (decision === "pending") {
    return "pending";
  }

  if (decision !== "approved") {
    return null;
  }

  if (execution === "not_started") {
    return "notExecuted";
  }

  if (execution !== null && RUNNING_EXECUTION_STATES.has(execution)) {
    return "running";
  }

  if (execution === "unknown") {
    const acknowledged = command.acknowledgedAt !== null && command.acknowledgedAt !== undefined;

    if (!acknowledged) {
      return "unknownUnacknowledged";
    }

    const outcome = normalized(command.verificationOutcome);

    if (outcome === "partial" || outcome === "unresolved") {
      return "unknownBlocked";
    }

    if (outcome === "completed" || outcome === "not_applied") {
      return null;
    }

    return "unknownVerificationRequired";
  }

  return null;
}

function collectResumeBlockers(
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
): string[] {
  const operationCounts = { pending: 0, notExecuted: 0, running: 0, unknown: 0 };

  for (const operation of operations) {
    const kind = operationBlockKind(operation);

    if (kind) {
      operationCounts[kind] += 1;
    }
  }

  const commandCounts: Record<CommandBlockKind, number> = {
    pending: 0,
    notExecuted: 0,
    running: 0,
    unknownUnacknowledged: 0,
    unknownVerificationRequired: 0,
    unknownBlocked: 0,
  };

  for (const command of commands) {
    const kind = commandBlockKind(command);

    if (kind) {
      commandCounts[kind] += 1;
    }
  }

  const blockers: string[] = [];

  if (operationCounts.pending > 0) {
    blockers.push(`${countPhrase(operationCounts.pending, "file operation")} awaiting approval`);
  }

  if (operationCounts.notExecuted > 0) {
    blockers.push(
      `${countPhrase(operationCounts.notExecuted, "approved file operation")} not executed`,
    );
  }

  if (operationCounts.running > 0) {
    blockers.push(`${countPhrase(operationCounts.running, "file operation")} still running`);
  }

  if (operationCounts.unknown > 0) {
    blockers.push(
      `${countPhrase(operationCounts.unknown, "file operation")} with unknown outcome (reconcile required)`,
    );
  }

  if (commandCounts.pending > 0) {
    blockers.push(`${countPhrase(commandCounts.pending, "command")} awaiting approval`);
  }

  if (commandCounts.notExecuted > 0) {
    blockers.push(`${countPhrase(commandCounts.notExecuted, "approved command")} not executed`);
  }

  if (commandCounts.running > 0) {
    blockers.push(`${countPhrase(commandCounts.running, "command")} still running`);
  }

  if (commandCounts.unknownUnacknowledged > 0) {
    blockers.push(
      `${countPhrase(commandCounts.unknownUnacknowledged, "unknown command outcome")} awaiting acknowledgment`,
    );
  }

  if (commandCounts.unknownVerificationRequired > 0) {
    blockers.push(
      `${countPhrase(commandCounts.unknownVerificationRequired, "unknown command outcome")} awaiting verification`,
    );
  }

  if (commandCounts.unknownBlocked > 0) {
    blockers.push(
      `${countPhrase(commandCounts.unknownBlocked, "command verification")} marked partial or unresolved`,
    );
  }

  return blockers;
}

function describeFileExecutionResult(result: DurableOperationExecutionResult): {
  error: string | null;
  notice: string | null;
} {
  const errorSummary = formatErrorSummary(result.errorCode, result.error);

  if (result.outcome === "unknown") {
    return {
      error:
        errorSummary ??
        "Outcome unknown — the file may or may not have changed. Review and reconcile before retrying.",
      notice: null,
    };
  }

  if (result.outcome === "failed") {
    return {
      error: errorSummary ?? "The operation failed.",
      notice: null,
    };
  }

  if (result.applied) {
    return { error: null, notice: "Operation applied." };
  }

  return {
    error: null,
    notice: "Operation did not apply any file changes.",
  };
}

function FingerprintRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-2xs text-ink-subtle">{label}</p>
      <p className="break-all font-mono text-[0.65rem] leading-4 text-ink-muted">
        {value || "unavailable"}
      </p>
    </div>
  );
}

function RunStatusHeader({ run }: { run: DurableAgentRun }) {
  const hint = runStatusHint(run.status);
  const errorSummary = formatErrorSummary(run.errorCode, run.error);
  const paused = isPausedRunStatus(run.status);
  const terminal = TERMINAL_RUN_STATUSES.has(run.status);
  const leaseExpired =
    !terminal &&
    !paused &&
    run.leaseExpiresAt !== null &&
    run.leaseExpiresAt <= Date.now();
  const unknownOutcome = runHasUnknownOutcome(run);
  const planSteps = recordedPlanSteps(run);

  return (
    <div className="space-y-2 rounded-lg border border-line bg-white/[0.02] p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 break-words text-sm font-medium text-foreground">{run.goal}</p>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
          {paused ? <Badge variant="warning">paused</Badge> : null}
          <Badge variant={runStatusVariant(run.status)}>{run.status}</Badge>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-2xs text-ink-subtle">
        <span>Version {run.runVersion}</span>
        <span aria-hidden="true">·</span>
        <span>{run.mode} mode</span>
        {run.stepsUsed > 0 ? (
          <>
            <span aria-hidden="true">·</span>
            <span>
              {run.stepsUsed} {run.stepsUsed === 1 ? "step" : "steps"}
            </span>
          </>
        ) : null}
        {run.toolCallsUsed > 0 ? (
          <>
            <span aria-hidden="true">·</span>
            <span>
              {run.toolCallsUsed} {run.toolCallsUsed === 1 ? "tool call" : "tool calls"}
            </span>
          </>
        ) : null}
      </div>
      {hint ? <p className="text-2xs text-ink-muted">{hint}</p> : null}
      {leaseExpired ? (
        <p className="text-2xs text-warning" role="status">
          Lease expired — recovery is available.
        </p>
      ) : null}
      {unknownOutcome ? (
        <p className="text-2xs leading-4 text-warning" role="status">
          A model request outcome may be unknown; it will not be retried automatically.
        </p>
      ) : null}
      {run.summary ? (
        <p className="whitespace-pre-wrap break-words text-2xs leading-4 text-ink-muted">
          {run.summary}
        </p>
      ) : null}
      {planSteps.length > 0 ? (
        <section
          aria-label="Recorded plan (informational)"
          className="space-y-1.5 rounded-md border border-line bg-white/[0.02] p-2.5"
        >
          <h4 className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle">
            <ListChecks className="size-3.5" aria-hidden="true" />
            Recorded plan (informational)
          </h4>
          <ol className="list-decimal space-y-0.5 pl-4 text-2xs leading-4 text-ink-muted">
            {planSteps.map((step, index) => (
              <li key={`${index}-${step}`}>{step}</li>
            ))}
          </ol>
          <p className="text-2xs text-ink-subtle">
            Informational only — steps are not tracked as completed.
          </p>
          {run.loopLimits ? (
            <p className="text-2xs text-ink-subtle">
              Budget: {run.stepsUsed}/{run.loopLimits.maxSteps} steps · {run.toolCallsUsed}/
              {run.loopLimits.maxToolCalls} tool calls
            </p>
          ) : null}
        </section>
      ) : null}
      {errorSummary ? (
        <p
          className="whitespace-pre-wrap break-words rounded-md border border-danger/25 bg-danger/[0.05] px-2.5 py-1.5 text-2xs text-danger"
          role="alert"
        >
          {errorSummary}
        </p>
      ) : null}
    </div>
  );
}

interface FileOperationsSectionProps {
  chatId: string;
  run: DurableAgentRun;
  operations: DurableOperationSummary[];
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
}

function FileOperationsSection({
  chatId,
  run,
  operations,
  isLoading,
  isError,
  errorMessage,
}: FileOperationsSectionProps) {
  const queryClient = useQueryClient();
  const headingId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const selected =
    operations.find((operation) => operation.id === selectedId) ?? operations[0] ?? null;
  const selectedOperationId = selected?.id ?? null;
  const detailQuery = useDurableOperationDetail(selectedOperationId);

  useEffect(() => {
    setActionError(null);
    setNotice(null);
  }, [selectedOperationId]);

  const runAction = async (
    action: "approve" | "reject" | "execute" | "reconcile" | "cancel",
  ) => {
    if (!selected || busy) {
      return;
    }

    const operationId = selected.id;
    const expectedRunVersion = selected.runVersion;

    setBusy(true);
    setActionError(null);
    setNotice(null);

    try {
      if (action === "approve") {
        await approveDurableOperation(operationId, expectedRunVersion);
        setNotice(
          "Approved. The file has not been changed yet — execute the operation to apply it.",
        );
      } else if (action === "reject") {
        await rejectDurableOperation(operationId, expectedRunVersion);
        setNotice("Rejected. The operation will not be applied.");
      } else if (action === "cancel") {
        const detail = await cancelDurableOperation(operationId, expectedRunVersion);

        if (normalized(detail.summary.decisionState) === "cancelled") {
          setNotice("Operation cancelled. The file will not be changed.");
        } else {
          setNotice("Cancellation requested.");
        }
      } else if (action === "execute") {
        const result = await executeDurableOperation(operationId, expectedRunVersion);
        const feedback = describeFileExecutionResult(result);
        setActionError(feedback.error);
        setNotice(feedback.notice);
      } else {
        const result = await reconcileUnknownFileOperation(operationId, expectedRunVersion);
        const feedback = describeFileExecutionResult(result);
        setActionError(feedback.error);
        setNotice(feedback.notice);
      }

      await invalidateDurableWorkflow(queryClient, {
        chatId,
        runId: run.id,
        operationId,
      });
    } catch (failure) {
      setActionError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const decision = selected ? normalized(selected.decisionState) : null;
  const execution = selected ? normalized(selected.executionState) : null;
  const terminalRun = TERMINAL_RUN_STATUSES.has(run.status);
  const canApprove = !terminalRun && decision === "pending";
  const canReject = decision === "pending";
  const canExecute = !terminalRun && decision === "approved" && execution === "not_started";
  const canCancelOperation = decision === "approved" && execution === "not_started";
  const canReconcile = execution === "unknown";
  const summaryError = selected
    ? formatErrorSummary(selected.errorCode, selected.errorMessage)
    : null;
  const detail = detailQuery.data;
  const selectedChangeKind =
    normalized(detail?.summary.changeKind) ?? normalized(selected?.changeKind);

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-2 rounded-lg border border-line bg-white/[0.02] p-3"
    >
      <h3
        id={headingId}
        className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle"
      >
        <FileDiff className="size-3.5" aria-hidden="true" />
        File operations
      </h3>

      {isLoading ? <p className="text-2xs text-ink-subtle">Loading file operations…</p> : null}
      {isError ? (
        <p className="text-2xs text-danger" role="alert">
          {errorMessage ?? "Could not load file operations."}
        </p>
      ) : null}
      {!isLoading && !isError && operations.length === 0 ? (
        <p className="text-2xs text-ink-subtle">No file operations for this run.</p>
      ) : null}

      {operations.length > 0 ? (
        <div className="space-y-1" role="group" aria-label="File operation list">
          {operations.map((operation) => {
            const active = operation.id === selected?.id;

            return (
              <button
                key={operation.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedId(operation.id);
                  setActionError(null);
                  setNotice(null);
                }}
                className={cn(
                  "w-full rounded-md border px-2.5 py-1.5 text-left transition-colors",
                  active
                    ? "border-accent/35 bg-accent/[0.06]"
                    : "border-line bg-white/[0.02] hover:border-line-strong",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span
                    className="min-w-0 truncate font-mono text-2xs text-ink-muted"
                    title={operation.relativePath}
                  >
                    {operation.relativePath}
                  </span>
                  <Badge variant={changeKindVariant(normalized(operation.changeKind))}>
                    {normalized(operation.changeKind) ?? "change"}
                  </Badge>
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-1">
                  <Badge variant={decisionVariant(normalized(operation.decisionState))}>
                    {normalized(operation.decisionState) ?? "unknown"}
                  </Badge>
                  <Badge variant={executionVariant(normalized(operation.executionState))}>
                    {normalized(operation.executionState) ?? "unknown"}
                  </Badge>
                  <span className="text-2xs text-ink-subtle">{operation.toolName}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {selected ? (
        <div className="rounded-md border border-line bg-white/[0.02]">
          <div className="border-b border-line px-3 py-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p
                  className="truncate font-mono text-2xs text-foreground"
                  title={selected.relativePath}
                >
                  {selected.relativePath}
                </p>
                <p className="mt-0.5 text-2xs text-ink-subtle">
                  {selected.toolName} · {normalized(selected.changeKind) ?? "change"} ·{" "}
                  {normalized(selected.decisionState) ?? "unknown"} /{" "}
                  {normalized(selected.executionState) ?? "unknown"}
                </p>
              </div>
              <Badge variant={changeKindVariant(normalized(selected.changeKind))}>
                {normalized(selected.changeKind) ?? "change"}
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
            {canApprove ? (
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => void runAction("approve")}
              >
                <Check aria-hidden="true" />
                Approve
              </Button>
            ) : null}
            {canReject ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => void runAction("reject")}
              >
                <X aria-hidden="true" />
                Reject
              </Button>
            ) : null}
            {canExecute ? (
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => void runAction("execute")}
              >
                <Play aria-hidden="true" />
                Execute
              </Button>
            ) : null}
            {canCancelOperation ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void runAction("cancel")}
              >
                <Square aria-hidden="true" />
                Cancel operation
              </Button>
            ) : null}
            {canReconcile ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void runAction("reconcile")}
              >
                <RefreshCw aria-hidden="true" />
                Reconcile unknown
              </Button>
            ) : null}
            {busy ? (
              <span className="inline-flex items-center gap-1.5 text-2xs text-ink-subtle">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                Working…
              </span>
            ) : null}
          </div>

          {actionError ? (
            <p
              className="border-b border-line px-3 py-2 text-2xs leading-4 text-danger"
              role="alert"
            >
              {actionError}
            </p>
          ) : null}
          {notice ? (
            <p
              className="border-b border-line px-3 py-2 text-2xs leading-4 text-ink-muted"
              role="status"
            >
              {notice}
            </p>
          ) : null}
          {summaryError && summaryError !== actionError ? (
            <p
              className="border-b border-line px-3 py-2 text-2xs leading-4 text-danger"
              role="alert"
            >
              {summaryError}
            </p>
          ) : null}

          {detailQuery.isPending ? (
            <p className="px-3 py-2 text-2xs text-ink-subtle">Loading file preview…</p>
          ) : null}
          {detailQuery.isError ? (
            <p className="px-3 py-2 text-2xs text-danger" role="alert">
              {toErrorMessage(detailQuery.error)}
            </p>
          ) : null}

          {detail ? (
            <div className="space-y-2 px-3 py-2">
              {canRenderOperationDiff(selectedChangeKind, detail) ? (
                <div className="overflow-hidden rounded-md border border-line bg-white/[0.02]">
                  <DiffPreview
                    relativePath={selected?.relativePath ?? detail.summary.relativePath}
                    changeKind={selectedChangeKind}
                    baseContent={detail.baseContent}
                    proposedContent={detail.proposedContent}
                  />
                </div>
              ) : detail.patchText ? (
                <TextPreview label="Patch" ariaLabel="Operation patch" content={detail.patchText} />
              ) : detail.baseContent !== null && detail.baseContent !== undefined ? (
                <TextPreview
                  label="Base content"
                  ariaLabel="Base content"
                  content={detail.baseContent}
                />
              ) : detail.proposedContent !== null && detail.proposedContent !== undefined ? (
                <TextPreview
                  label="Proposed content"
                  ariaLabel="Proposed content"
                  content={detail.proposedContent}
                />
              ) : (
                <p className="text-2xs text-ink-subtle">
                  No diff or patch preview is available for this operation.
                </p>
              )}
              {detail.result !== null && detail.result !== undefined ? (
                <TextPreview
                  label="Result"
                  ariaLabel="Operation result"
                  content={stringifyResult(detail.result)}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

interface CommandsSectionProps {
  chatId: string;
  run: DurableAgentRun;
  commands: DurableCommandSummary[];
  verification: VerificationSummary | null;
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
}

function CommandsSection({
  chatId,
  run,
  commands,
  verification,
  isLoading,
  isError,
  errorMessage,
}: CommandsSectionProps) {
  const queryClient = useQueryClient();
  const headingId = useId();
  const cancelHintId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verificationOutcome, setVerificationOutcome] = useState<VerificationOutcome | "">("");
  const [verificationNote, setVerificationNote] = useState("");
  const selected = commands.find((command) => command.id === selectedId) ?? commands[0] ?? null;
  const selectedCommandId = selected?.id ?? null;
  const detailQuery = useDurableCommandDetail(selectedCommandId);

  useEffect(() => {
    setVerificationOutcome("");
    setVerificationNote("");
    setActionError(null);
    setNotice(null);
  }, [selectedCommandId]);

  const runCommandAction = async (
    action: "approve" | "reject" | "execute" | "cancel" | "acknowledge",
  ) => {
    if (!selected || busy) {
      return;
    }

    const commandId = selected.id;
    const expectedRunVersion = selected.runVersion;

    setBusy(true);
    setActionError(null);
    setNotice(null);

    try {
      if (action === "approve") {
        await approveDurableCommand(commandId, expectedRunVersion);
        setNotice("Approved. The command has not been executed.");
      } else if (action === "reject") {
        await rejectDurableCommand(commandId, expectedRunVersion);
        setNotice("Rejected. The command will not be executed.");
      } else if (action === "execute") {
        const detail = await executeDurableCommand(commandId, expectedRunVersion);
        const errorSummary = formatErrorSummary(
          detail.summary.errorCode,
          detail.summary.errorMessage,
        );
        const executionState = normalized(detail.summary.executionState);

        if (errorSummary) {
          setActionError(errorSummary);
        } else if (executionState === "succeeded") {
          setNotice("Command completed.");
        } else if (executionState === "failed") {
          setActionError("The command failed.");
        } else if (executionState === "unknown") {
          setNotice("Command execution outcome is unknown. Review the warning below.");
        } else {
          setNotice("Execution requested. The command may still be running.");
        }
      } else if (action === "cancel") {
        const detail = await cancelDurableCommand(commandId, expectedRunVersion);
        const decisionState = normalized(detail.summary.decisionState);
        const executionState = normalized(detail.summary.executionState);
        const errorSummary = formatErrorSummary(
          detail.summary.errorCode,
          detail.summary.errorMessage,
        );

        if (executionState === "unknown") {
          setActionError(
            "Cancellation requested, but the command outcome is unknown; verify it below.",
          );
        } else if (
          decisionState === "cancelled" ||
          executionState === "cancelled" ||
          executionState === "not_required"
        ) {
          setNotice("Command cancelled.");
        } else if (executionState !== null && RUNNING_EXECUTION_STATES.has(executionState)) {
          setNotice("Cancellation requested. The command is still running.");
        } else if (errorSummary) {
          setActionError(errorSummary);
        } else {
          setNotice("Cancellation requested.");
        }
      } else {
        const detail = await acknowledgeDurableCommandUnknown(commandId, expectedRunVersion);
        const errorSummary = formatErrorSummary(
          detail.summary.errorCode,
          detail.summary.errorMessage,
        );

        if (errorSummary) {
          setActionError(errorSummary);
        } else {
          setNotice("Unknown outcome acknowledged. Record verification to unblock the run.");
        }
      }

      await invalidateDurableWorkflow(queryClient, {
        chatId,
        runId: run.id,
        commandId,
      });
    } catch (failure) {
      setActionError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selected || busy || !verificationOutcome) {
      return;
    }

    const commandId = selected.id;
    const expectedRunVersion = selected.runVersion;
    const submittedOutcome = verificationOutcome;

    setBusy(true);
    setActionError(null);
    setNotice(null);

    try {
      const detail = await verifyDurableCommandUnknown(
        commandId,
        expectedRunVersion,
        submittedOutcome,
        verificationNote.trim() || null,
      );
      const errorSummary = formatErrorSummary(
        detail.summary.errorCode,
        detail.summary.errorMessage,
      );

      if (errorSummary) {
        setActionError(errorSummary);
      } else {
        const recordedOutcome = normalized(detail.summary.verificationOutcome) ?? submittedOutcome;

        if (recordedOutcome === "completed" || recordedOutcome === "not_applied") {
          setNotice(
            `Verification recorded as ${recordedOutcome}. This is your attestation, not an observed exit code.`,
          );
        } else {
          setNotice(
            `Verification recorded as ${recordedOutcome}. The run stays blocked until this is resolved.`,
          );
        }

        setVerificationOutcome("");
        setVerificationNote("");
      }

      await invalidateDurableWorkflow(queryClient, {
        chatId,
        runId: run.id,
        commandId,
      });
    } catch (failure) {
      setActionError(toErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const decision = selected ? normalized(selected.decisionState) : null;
  const execution = selected ? normalized(selected.executionState) : null;
  const terminalRun = TERMINAL_RUN_STATUSES.has(run.status);
  const canApprove = !terminalRun && decision === "pending";
  const canReject = decision === "pending";
  const canExecute = !terminalRun && decision === "approved" && execution === "not_started";
  const canCancel =
    decision === "approved" &&
    (execution === "not_started" ||
      (execution !== null && RUNNING_EXECUTION_STATES.has(execution)));
  const isUnknown = execution === "unknown";
  const acknowledged = selected?.acknowledgedAt !== null && selected?.acknowledgedAt !== undefined;
  const verificationState = selected ? normalized(selected.verificationState) : null;
  const verificationOutcomeValue = selected ? normalized(selected.verificationOutcome) : null;
  const verificationAttested =
    verificationState === "verified" &&
    (verificationOutcomeValue === "completed" || verificationOutcomeValue === "not_applied");
  const verificationOutcomePending =
    !verificationAttested &&
    (verificationOutcomeValue === "partial" || verificationOutcomeValue === "unresolved");
  const commandText = selected ? commandDisplayText(selected) : "";
  const receipt = findCommandReceipt(verification, selected);
  const cancellationMetadata =
    normalized(selected?.errorCode) === "command_cancelled" &&
    (decision === "cancelled" || execution === "cancelled" || execution === "not_required");
  const summaryError =
    selected && !cancellationMetadata
      ? formatErrorSummary(selected.errorCode, selected.errorMessage)
      : null;
  const detailSummary = detailQuery.data?.summary;
  const stdout =
    normalized(detailSummary?.stdout) ?? (selected ? normalized(selected.stdout) : null);
  const stderr =
    normalized(detailSummary?.stderr) ?? (selected ? normalized(selected.stderr) : null);
  const outputTruncated = detailSummary?.outputTruncated ?? selected?.outputTruncated ?? false;
  const commandResult = detailQuery.data?.result;
  const commandResultText =
    commandResult !== null && commandResult !== undefined ? stringifyResult(commandResult) : null;
  const receiptParser = receipt?.parser ?? null;
  const testSummary = useMemo(() => {
    if (receipt) {
      return receiptParser ? parserTestSummary(receiptParser) : null;
    }

    if (!selected) {
      return null;
    }

    if (execution !== null && RUNNING_EXECUTION_STATES.has(execution)) {
      return null;
    }

    return (
      parseTestSummary(stdout) ?? (commandResultText ? parseTestSummary(commandResultText) : null)
    );
  }, [commandResultText, execution, receipt, receiptParser, selected, stdout]);
  const parserEvidenceSafe = receipt ? receiptGreenEligible(receipt) : false;
  const parserAdvisoryNote = receipt
    ? undefined
    : "Advisory only — parsed from raw command output without a native verification receipt; not independent proof.";
  const headerExecutionVariant =
    receipt && execution === "succeeded" && !receiptGreenEligible(receipt)
      ? "neutral"
      : executionVariant(execution);

  return (
    <section
      id={DURABLE_COMMANDS_SECTION_ID}
      aria-labelledby={headingId}
      className="space-y-2 rounded-lg border border-line bg-white/[0.02] p-3"
    >
      <h3
        id={headingId}
        className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle"
      >
        <Terminal className="size-3.5" aria-hidden="true" />
        Commands
      </h3>

      {isLoading ? <p className="text-2xs text-ink-subtle">Loading commands…</p> : null}
      {isError ? (
        <p className="text-2xs text-danger" role="alert">
          {errorMessage ?? "Could not load commands."}
        </p>
      ) : null}
      {!isLoading && !isError && commands.length === 0 ? (
        <p className="text-2xs text-ink-subtle">No commands for this run.</p>
      ) : null}

      {commands.length > 0 ? (
        <div className="space-y-1" role="group" aria-label="Command list">
          {commands.map((command) => {
            const active = command.id === selected?.id;
            const commandLabel = commandDisplayText(command);

            return (
              <button
                key={command.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedId(command.id);
                  setActionError(null);
                  setNotice(null);
                }}
                className={cn(
                  "w-full rounded-md border px-2.5 py-1.5 text-left transition-colors",
                  active
                    ? "border-accent/35 bg-accent/[0.06]"
                    : "border-line bg-white/[0.02] hover:border-line-strong",
                )}
              >
                <span
                  className="block truncate font-mono text-2xs text-ink-muted"
                  title={commandLabel}
                >
                  {commandLabel}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-1">
                  <Badge variant={decisionVariant(normalized(command.decisionState))}>
                    {normalized(command.decisionState) ?? "unknown"}
                  </Badge>
                  <Badge variant={executionVariant(normalized(command.executionState))}>
                    {normalized(command.executionState) ?? "unknown"}
                  </Badge>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {selected ? (
        <div className="rounded-md border border-line bg-white/[0.02]">
          <div className="space-y-1 border-b border-line px-3 py-2">
            {decision === "pending" ? (
              <CommandReview program={selected.program} commandArguments={selected.arguments} />
            ) : (
              <p className="break-all font-mono text-2xs text-foreground">{commandText}</p>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={decisionVariant(decision)}>{decision ?? "unknown"}</Badge>
              <Badge variant={headerExecutionVariant}>{execution ?? "unknown"}</Badge>
              <span className="ml-auto text-2xs text-ink-subtle">
                {selected.exitCode !== null && selected.exitCode !== undefined
                  ? `exit ${selected.exitCode}`
                  : ""}
              </span>
            </div>
            <p className="text-2xs text-ink-subtle">
              cwd {normalized(selected.cwdRelative) ?? "."} ·{" "}
              {normalized(selected.riskLevel) ?? "unknown"} risk · timeout {selected.timeoutSeconds}
              s
            </p>
            {receipt ? (
              <div
                role="group"
                aria-label="Receipt evidence"
                className="flex flex-wrap items-center gap-1.5 pt-1"
              >
                <span className="text-2xs text-ink-subtle">Evidence</span>
                <ReceiptFreshnessBadge
                  receipt={receipt}
                  extraStaleReasons={verification?.staleReasons}
                />
                <ReceiptEvidenceBadge receipt={receipt} />
              </div>
            ) : null}
            <p className="text-2xs text-ink-subtle">
              Reason: {normalized(selected.reason) ?? "No reason provided."}
            </p>
          </div>

          <div className="flex items-start gap-1.5 border-b border-line bg-warning/[0.04] px-3 py-2">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden="true" />
            <p className="text-2xs leading-4 text-ink-muted">{COMMAND_DISCLOSURE}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
            {canApprove ? (
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => void runCommandAction("approve")}
              >
                <Check aria-hidden="true" />
                Approve
              </Button>
            ) : null}
            {canReject ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => void runCommandAction("reject")}
              >
                <X aria-hidden="true" />
                Reject
              </Button>
            ) : null}
            {canExecute ? (
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => void runCommandAction("execute")}
              >
                <Play aria-hidden="true" />
                Execute
              </Button>
            ) : null}
            {canCancel ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                aria-describedby={cancelHintId}
                onClick={() => void runCommandAction("cancel")}
              >
                <Square aria-hidden="true" />
                Cancel execution
              </Button>
            ) : null}
            {busy ? (
              <span className="inline-flex items-center gap-1.5 text-2xs text-ink-subtle">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                Working…
              </span>
            ) : null}
          </div>

          {canCancel ? (
            <p
              id={cancelHintId}
              className="border-b border-line px-3 py-2 text-2xs leading-4 text-ink-subtle"
            >
              {execution === "not_started"
                ? COMMAND_CANCEL_NOT_STARTED_HINT
                : COMMAND_CANCEL_RUNNING_HINT}
            </p>
          ) : null}

          {isUnknown ? (
            <div className="space-y-2 border-b border-line bg-warning/[0.06] px-3 py-2">
              <p className="text-2xs leading-4 text-warning" role="alert">
                {UNKNOWN_COMMAND_WARNING}
              </p>
              {normalized(selected.unknownReason) ? (
                <p className="text-2xs leading-4 text-ink-muted">
                  Reason: {normalized(selected.unknownReason)}
                </p>
              ) : null}
              <p className="text-2xs text-ink-subtle">
                Verification state: {verificationState ?? "not recorded"}
              </p>

              {!acknowledged ? (
                <>
                  <p className="text-2xs leading-4 text-ink-subtle">
                    Acknowledge the unknown outcome before recording verification. Acknowledgment
                    does not prove success or failure.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void runCommandAction("acknowledge")}
                  >
                    <AlertCircle aria-hidden="true" />
                    Acknowledge unknown outcome
                  </Button>
                </>
              ) : (
                <>
                  {verificationAttested ? (
                    <div className="space-y-1 rounded-md border border-line bg-white/[0.02] p-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-2xs text-ink-subtle">Recorded verification</span>
                        {verificationOutcomeValue ? (
                          <Badge variant={verificationOutcomeVariant(verificationOutcomeValue)}>
                            {verificationOutcomeValue}
                          </Badge>
                        ) : null}
                        <Badge variant="warning">User-attested — no observed exit code</Badge>
                      </div>
                      <p className="text-2xs text-ink-muted">
                        Outcome: {verificationOutcomeValue ?? "not recorded"}
                      </p>
                      <FingerprintRow
                        label="Pre-execution fingerprint"
                        value={selected.preExecutionFingerprint}
                      />
                      <FingerprintRow
                        label="Verification fingerprint"
                        value={selected.verificationFingerprint}
                      />
                      {normalized(selected.verificationNote) ? (
                        <p className="whitespace-pre-wrap break-words text-2xs text-ink-muted">
                          Note: {normalized(selected.verificationNote)}
                        </p>
                      ) : null}
                      {selected.verifiedAt !== null && selected.verifiedAt !== undefined ? (
                        <p className="break-all text-2xs text-ink-subtle">
                          Verified at {new Date(selected.verifiedAt).toISOString()}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {verificationOutcomePending ? (
                    <div className="space-y-1 rounded-md border border-line bg-white/[0.02] p-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-2xs text-ink-subtle">
                          Verification still required
                        </span>
                        {verificationOutcomeValue ? (
                          <Badge variant={verificationOutcomeVariant(verificationOutcomeValue)}>
                            {verificationOutcomeValue}
                          </Badge>
                        ) : null}
                        <Badge variant="warning">Run remains blocked</Badge>
                      </div>
                      <p className="text-2xs text-ink-muted">
                        Outcome: {verificationOutcomeValue ?? "not recorded"}
                      </p>
                      <FingerprintRow
                        label="Pre-execution fingerprint"
                        value={selected.preExecutionFingerprint}
                      />
                      <FingerprintRow
                        label="Verification fingerprint"
                        value={selected.verificationFingerprint}
                      />
                      {normalized(selected.verificationNote) ? (
                        <p className="whitespace-pre-wrap break-words text-2xs text-ink-muted">
                          Note: {normalized(selected.verificationNote)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <form onSubmit={handleVerify} className="space-y-2">
                    <p className="text-2xs leading-4 text-ink-muted">
                      Marking completed or not_applied is your own attestation that the command ran
                      or did not run; it is not an observed exit code. partial and unresolved keep
                      the run blocked. The verification fingerprint is a fresh workspace snapshot,
                      not proof of external or network side effects.
                    </p>
                    <label className="block">
                      <span className="mb-1 block text-2xs text-ink-subtle">
                        Verification outcome
                      </span>
                      <select
                        aria-label="Verification outcome"
                        value={verificationOutcome}
                        disabled={busy}
                        onChange={(event) =>
                          setVerificationOutcome(event.target.value as VerificationOutcome | "")
                        }
                        className="h-8 w-full rounded-md border border-line bg-white/[0.03] px-2 text-xs text-foreground focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="">Select outcome…</option>
                        <option value="completed">completed</option>
                        <option value="not_applied">not_applied</option>
                        <option value="partial">partial</option>
                        <option value="unresolved">unresolved</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-2xs text-ink-subtle">
                        Verification note (optional)
                      </span>
                      <textarea
                        aria-label="Verification note"
                        value={verificationNote}
                        disabled={busy}
                        rows={2}
                        onChange={(event) => setVerificationNote(event.target.value)}
                        spellCheck={false}
                        className="scrollbar-thin block w-full resize-y rounded-md border border-line bg-white/[0.03] px-2 py-1.5 text-xs text-foreground placeholder:text-ink-subtle focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </label>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={busy || !verificationOutcome}
                    >
                      <Check aria-hidden="true" />
                      Record verification
                    </Button>
                  </form>
                </>
              )}
            </div>
          ) : null}

          {actionError ? (
            <p
              className="border-b border-line px-3 py-2 text-2xs leading-4 text-danger"
              role="alert"
            >
              {actionError}
            </p>
          ) : null}
          {notice ? (
            <p
              className="border-b border-line px-3 py-2 text-2xs leading-4 text-ink-muted"
              role="status"
            >
              {notice}
            </p>
          ) : null}
          {summaryError && summaryError !== actionError ? (
            <p
              className="border-b border-line px-3 py-2 text-2xs leading-4 text-danger"
              role="alert"
            >
              {summaryError}
            </p>
          ) : null}

          {decision === "rejected" ? (
            <p className="border-b border-line px-3 py-2 text-2xs text-ink-subtle">
              Rejected — the command will not be executed.
            </p>
          ) : null}
          {decision === "cancelled" ? (
            <p className="border-b border-line px-3 py-2 text-2xs text-ink-subtle">
              Cancelled — the command will not be executed.
            </p>
          ) : null}

          {testSummary ? (
            <CommandTestSummary
              summary={testSummary}
              framework={receiptParser?.framework ?? null}
              confidence={receiptParser?.confidence ?? null}
              parserVersion={receiptParser?.parserVersion ?? null}
              truncatedInput={receiptParser?.truncatedInput ?? false}
              evidenceSafe={parserEvidenceSafe}
              advisoryNote={parserAdvisoryNote}
            />
          ) : null}

          {stdout || stderr || outputTruncated ? (
            <div className="space-y-2 px-3 py-2">
              {stdout ? (
                <div>
                  <p className="mb-1 text-2xs text-ink-subtle">stdout</p>
                  <pre
                    aria-label="Command stdout"
                    className="scrollbar-thin max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-[#0b0e13] p-2 font-mono text-[0.65rem] leading-4 text-ink-muted"
                  >
                    {stdout}
                  </pre>
                </div>
              ) : null}
              {stderr ? (
                <div>
                  <p className="mb-1 text-2xs text-ink-subtle">stderr</p>
                  <pre
                    aria-label="Command stderr"
                    className="scrollbar-thin max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-[#0b0e13] p-2 font-mono text-[0.65rem] leading-4 text-danger"
                  >
                    {stderr}
                  </pre>
                </div>
              ) : null}
              {outputTruncated ? (
                <p className="text-2xs text-warning">Output was truncated.</p>
              ) : null}
            </div>
          ) : null}

          {commandResult !== null && commandResult !== undefined ? (
            <div className="border-t border-line px-3 py-2">
              <TextPreview
                label="Result"
                ariaLabel="Command result"
                content={stringifyResult(commandResult)}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

interface ResumeSectionProps {
  run: DurableAgentRun;
  operations: DurableOperationSummary[];
  commands: DurableCommandSummary[];
  isLoading: boolean;
  queryError: string | null;
  onResumeStart: () => void;
  onResumeResult: (result: DurableWorkflowResumeResult) => void;
  onResumeError: (message: string) => void;
}

function ResumeSection({
  run,
  operations,
  commands,
  isLoading,
  queryError,
  onResumeStart,
  onResumeResult,
  onResumeError,
}: ResumeSectionProps) {
  const queryClient = useQueryClient();
  const headingId = useId();
  const reasonId = useId();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const blockers = useMemo(
    () => collectResumeBlockers(operations, commands),
    [operations, commands],
  );
  const disabled = busy || isLoading || Boolean(queryError) || blockers.length > 0;

  const handleResume = async () => {
    if (inFlight.current || disabled) {
      return;
    }

    inFlight.current = true;
    setBusy(true);
    onResumeStart();

    try {
      const resumed = await resumeDurableProjectAgent(run.id, run.runVersion);
      onResumeResult(resumed);
      await queryClient.invalidateQueries();
    } catch (failure) {
      onResumeError(toErrorMessage(failure));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  let reason = "All operations and commands are resolved.";

  if (isLoading) {
    reason = "Loading operation results…";
  } else if (queryError) {
    reason = "Operation results are unavailable.";
  } else if (blockers.length > 0) {
    reason = "Resolve the remaining items before resuming.";
  }

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-2 rounded-lg border border-line bg-white/[0.02] p-3"
    >
      <h3
        id={headingId}
        className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle"
      >
        <RotateCcw className="size-3.5" aria-hidden="true" />
        Resume
      </h3>

      {queryError ? (
        <p className="text-2xs text-danger" role="alert">
          {queryError}
        </p>
      ) : null}

      {!isLoading && !queryError && blockers.length > 0 ? (
        <div className="space-y-1">
          <p className="text-2xs text-ink-muted">Resolve the remaining items before resuming:</p>
          <ul className="list-disc space-y-0.5 pl-4 text-2xs text-ink-subtle">
            {blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p id={reasonId} className="text-2xs text-ink-subtle">
        {reason}
      </p>

      <Button
        variant="primary"
        size="sm"
        disabled={disabled}
        aria-describedby={reasonId}
        onClick={() => void handleResume()}
      >
        {busy ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Play aria-hidden="true" />
        )}
        {busy ? "Resuming…" : "Resume agent"}
      </Button>
    </section>
  );
}

function RunControlsSection({ run }: { run: DurableAgentRun }) {
  const queryClient = useQueryClient();
  const headingId = useId();
  const cancelDisclosureId = useId();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState<"cancel" | "recover" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const terminal = TERMINAL_RUN_STATUSES.has(run.status);
  const canRecover = canRecoverRun(run);

  if (terminal && !notice && !actionError) {
    return null;
  }

  const handleCancel = async () => {
    if (inFlight.current || busy !== null) {
      return;
    }

    inFlight.current = true;
    setBusy("cancel");
    setActionError(null);
    setNotice("Cancellation requested…");

    try {
      const updated = await cancelAgentRun(run.id, run.runVersion);
      setNotice(cancellationOutcomeNotice(updated.status));
    } catch (failure) {
      setNotice(null);
      setActionError(toErrorMessage(failure));
    } finally {
      await queryClient.invalidateQueries().catch(() => undefined);
      inFlight.current = false;
      setBusy(null);
    }
  };

  const handleRecover = async () => {
    if (inFlight.current || busy !== null) {
      return;
    }

    inFlight.current = true;
    setBusy("recover");
    setActionError(null);
    setNotice("Recovery requested…");

    try {
      const updated = await recoverAgentRun(run.id, null);
      setNotice(recoveryOutcomeNotice(updated.status));
    } catch (failure) {
      setNotice(null);
      setActionError(toErrorMessage(failure));
    } finally {
      await queryClient.invalidateQueries().catch(() => undefined);
      inFlight.current = false;
      setBusy(null);
    }
  };

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-2 rounded-lg border border-line bg-white/[0.02] p-3"
    >
      <h3
        id={headingId}
        className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle"
      >
        <Square className="size-3.5" aria-hidden="true" />
        Run controls
      </h3>

      {!terminal ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={busy !== null}
              aria-describedby={cancelDisclosureId}
              onClick={() => void handleCancel()}
            >
              <Square aria-hidden="true" />
              Cancel run
            </Button>
            {canRecover ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy !== null}
                onClick={() => void handleRecover()}
              >
                <RefreshCw aria-hidden="true" />
                Recover run
              </Button>
            ) : null}
            {busy ? (
              <span className="inline-flex items-center gap-1.5 text-2xs text-ink-subtle">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                {busy === "cancel" ? "Cancelling…" : "Recovering…"}
              </span>
            ) : null}
          </div>
          <p id={cancelDisclosureId} className="text-2xs leading-4 text-ink-subtle">
            {CANCEL_RUN_DISCLOSURE}
          </p>
        </>
      ) : null}

      {actionError ? (
        <p
          className="whitespace-pre-wrap break-words rounded-md border border-danger/25 bg-danger/[0.05] px-2.5 py-1.5 text-2xs text-danger"
          role="alert"
        >
          {actionError}
        </p>
      ) : null}
      {notice ? (
        <p
          className="whitespace-pre-wrap break-words rounded-md border border-line bg-white/[0.02] px-2.5 py-1.5 text-2xs leading-4 text-ink-muted"
          role="status"
        >
          {notice}
        </p>
      ) : null}
    </section>
  );
}

function PendingWorkSummary({ counts }: { counts: PendingWorkCounts }) {
  if (counts.pendingApprovals === 0 && counts.pendingExecutions === 0 && counts.unresolved === 0) {
    return null;
  }

  return (
    <section
      aria-label="Pending work"
      className="space-y-2 rounded-lg border border-line bg-white/[0.02] p-3"
    >
      <h3 className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle">
        <AlertCircle className="size-3.5" aria-hidden="true" />
        Pending work
      </h3>
      <div className="flex flex-wrap items-center gap-1.5">
        {counts.pendingApprovals > 0 ? (
          <Badge variant="warning">
            {countPhrase(counts.pendingApprovals, "approval")} pending
          </Badge>
        ) : null}
        {counts.pendingExecutions > 0 ? (
          <Badge variant="accent">
            {countPhrase(counts.pendingExecutions, "operation")} pending or active
          </Badge>
        ) : null}
        {counts.unresolved > 0 ? (
          <Badge variant="danger">{counts.unresolved} unresolved/unknown</Badge>
        ) : null}
      </div>
    </section>
  );
}

interface RunWorkflowProps {
  chatId: string;
  run: DurableAgentRun;
  onResumed?: (result: DurableWorkflowResumeResult) => void;
}

function RunWorkflow({ chatId, run, onResumed }: RunWorkflowProps) {
  const active = !TERMINAL_RUN_STATUSES.has(run.status);
  const { operations: operationsQuery, commands: commandsQuery } = useDurableRunWorkflow(
    run.id,
    active,
  );
  const timelineQuery = useDurableRunTimeline(run.id);
  const timeline = timelineQuery.data;
  const verification = timeline?.verification ?? null;
  const operations = useMemo(() => operationsQuery.data ?? [], [operationsQuery.data]);
  const commands = useMemo(() => commandsQuery.data ?? [], [commandsQuery.data]);
  const pendingCounts = useMemo(
    () => collectPendingWorkCounts(operations, commands),
    [operations, commands],
  );
  const [resumeResult, setResumeResult] = useState<DurableWorkflowResumeResult | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const workflowLoading = operationsQuery.isPending || commandsQuery.isPending;
  let workflowError: string | null = null;

  if (operationsQuery.isError) {
    workflowError = toErrorMessage(operationsQuery.error);
  } else if (commandsQuery.isError) {
    workflowError = toErrorMessage(commandsQuery.error);
  }

  return (
    <div className="space-y-3">
      <PendingWorkSummary counts={pendingCounts} />
      <DurableVerificationSection
        completion={timeline?.completion ?? null}
        verification={verification}
        isLoading={Boolean(timelineQuery.isPending) && !timeline}
        errorMessage={timelineQuery.isError ? toErrorMessage(timelineQuery.error) : null}
      />
      <FileOperationsSection
        chatId={chatId}
        run={run}
        operations={operations}
        isLoading={operationsQuery.isPending}
        isError={operationsQuery.isError}
        errorMessage={operationsQuery.isError ? toErrorMessage(operationsQuery.error) : null}
      />
      <CommandsSection
        chatId={chatId}
        run={run}
        commands={commands}
        verification={verification}
        isLoading={commandsQuery.isPending}
        isError={commandsQuery.isError}
        errorMessage={commandsQuery.isError ? toErrorMessage(commandsQuery.error) : null}
      />
      <RunControlsSection run={run} />
      {run.status === "awaiting_operation_results" || run.status === "interrupted" ? (
        <ResumeSection
          run={run}
          operations={operations}
          commands={commands}
          isLoading={workflowLoading}
          queryError={workflowError}
          onResumeStart={() => {
            setResumeResult(null);
            setResumeError(null);
          }}
          onResumeResult={(result) => {
            setResumeResult(result);
            onResumed?.(result);
          }}
          onResumeError={(message) => setResumeError(message)}
        />
      ) : null}
      {resumeResult || resumeError ? (
        <div className="space-y-1 rounded-lg border border-line bg-white/[0.02] p-3">
          {resumeResult ? (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-2xs text-ink-subtle">Resume result</span>
                <Badge variant={resumeStatusVariant(resumeResult.status)}>
                  {resumeResult.status}
                </Badge>
              </div>
              {resumeResult.summary ? (
                <p className="whitespace-pre-wrap break-words text-2xs leading-4 text-ink-muted">
                  {resumeResult.summary}
                </p>
              ) : null}
              {resumeResult.error ? (
                <p className="whitespace-pre-wrap break-words text-2xs text-danger" role="alert">
                  {resumeResult.error}
                </p>
              ) : null}
            </>
          ) : null}
          {resumeError ? (
            <p className="whitespace-pre-wrap break-words text-2xs text-danger" role="alert">
              {resumeError}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function DurableWorkflowPanel({ chatId, onResumed }: DurableWorkflowPanelProps) {
  const desktop = isDesktopRuntime();
  const runsQuery = useDurableRuns(chatId);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const runs = useMemo(() => {
    const data = runsQuery.data ?? [];
    return [...data].sort((left, right) => right.createdAt - left.createdAt);
  }, [runsQuery.data]);

  const renderEmpty = (description: string) => (
    <div className="flex min-h-[280px] items-center justify-center">
      <EmptyState icon={Bot} title="No durable agent runs" description={description} />
    </div>
  );

  if (!chatId) {
    return renderEmpty("Open a chat to inspect durable agent runs, approvals, and results.");
  }

  if (!desktop) {
    return renderEmpty("Durable agent runs require the Kloster desktop app.");
  }

  if (runsQuery.isPending) {
    return <p className="text-xs text-ink-subtle">Loading durable agent runs…</p>;
  }

  if (runsQuery.isError && runs.length === 0) {
    return (
      <div className="space-y-2">
        <p
          className="rounded-md border border-danger/25 bg-danger/[0.05] px-2.5 py-1.5 text-2xs text-danger"
          role="alert"
        >
          {toErrorMessage(runsQuery.error)}
        </p>
        {renderEmpty("Durable agent runs from this chat will appear here.")}
      </div>
    );
  }

  if (runs.length === 0) {
    return renderEmpty(
      "Durable agent runs from this chat will appear here with their approvals, commands, and results.",
    );
  }

  const selectedRun = runs.find((run) => run.id === selectedRunId) ?? runs[0];

  return (
    <div className="space-y-3">
      {runsQuery.isError ? (
        <p
          className="rounded-md border border-danger/25 bg-danger/[0.05] px-2.5 py-1.5 text-2xs text-danger"
          role="alert"
        >
          {toErrorMessage(runsQuery.error)}
        </p>
      ) : null}

      {runs.length > 1 ? (
        <label className="block">
          <span className="mb-1 block text-2xs text-ink-subtle">Durable run</span>
          <select
            value={selectedRun.id}
            onChange={(event) => setSelectedRunId(event.target.value)}
            className="h-8 w-full rounded-md border border-line bg-white/[0.03] px-2 text-xs text-foreground focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/15"
          >
            {runs.map((run) => (
              <option key={run.id} value={run.id}>
                {run.goal} — {run.status} (v{run.runVersion})
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <RunStatusHeader run={selectedRun} />
      <RunWorkflow key={selectedRun.id} chatId={chatId} run={selectedRun} onResumed={onResumed} />
    </div>
  );
}
