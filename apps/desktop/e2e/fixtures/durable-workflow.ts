import type { Page } from "@playwright/test";
import type {
  CompletionAssessment,
  CompletionExecutionSummary,
  CompletionVerificationResult,
  DurableAgentRun,
  DurableAttentionSummary,
  DurableCommandDetail,
  DurableCommandKind,
  DurableCommandSummary,
  DurableCommandVerificationOutcome,
  DurableConfidence,
  DurableEvidenceKind,
  DurableFreshness,
  DurableOperationDetail,
  DurableOperationExecutionResult,
  DurableOperationSummary,
  DurableRunTimeline,
  DurableVerificationStatus,
  ParsedTestSummary,
  VerificationReceipt,
  VerificationSummary,
} from "../../src/types/durable-agent";
import type { ChatMessageRecord } from "../../src/types/message";
import type { ChatShell, Project } from "../../src/types/project";

export const PROJECT_ID = "project-1";
export const CHAT_ID = "chat-1";
export const BASE_TIME = 1_700_000_000_000;

export function makeRun(overrides: Partial<DurableAgentRun> = {}): DurableAgentRun {
  return {
    id: "run-1",
    chatId: CHAT_ID,
    projectId: PROJECT_ID,
    goal: "Apply the requested change",
    mode: "agent",
    workflowKind: "durable",
    status: "awaiting_approval",
    provider: "openai-compatible",
    modelId: "gpt-e2e-model",
    modelSettings: { maxTokens: 32_000 },
    loopLimits: {
      maxSteps: 6,
      maxContextChars: 60_000,
      maxToolCalls: 20,
      toolTimeoutMs: 30_000,
      maxDuplicateToolCalls: 3,
      requirePlan: true,
    },
    promptVersion: "v1",
    toolDefsHash: "tool-defs-hash",
    contextSnapshot: "",
    workspaceFingerprint: "fp-workspace-before",
    reportedWorkspaceFingerprint: null,
    summary: null,
    error: null,
    errorCode: null,
    stepCount: 1,
    leaseOwner: null,
    leaseEpoch: 0,
    leaseExpiresAt: null,
    runVersion: 4,
    checkpointSeq: 1,
    cancelRequestedAt: null,
    plan: null,
    stepsUsed: 0,
    nonFinalFailures: 0,
    parseFailures: 0,
    planRecoveryFailures: 0,
    planRecorded: false,
    toolCallsUsed: 0,
    archived: false,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
    ...overrides,
  };
}

export function makeOperation(
  overrides: Partial<DurableOperationSummary> = {},
): DurableOperationSummary {
  return {
    id: "op-1",
    runId: "run-1",
    modelRequestId: "req-1",
    checkpointSeq: 1,
    modelTurnIndex: 0,
    originKind: "native_tool_call",
    toolCallId: "call-op-1",
    actionIndex: 0,
    toolName: "edit_file",
    changeKind: "modify",
    relativePath: "src/main.ts",
    decisionState: "pending",
    executionState: "not_started",
    claimedAt: null,
    startedAt: null,
    finishedAt: null,
    errorCode: null,
    errorMessage: null,
    runVersion: 4,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
    ...overrides,
  };
}

export function makeOperationDetail(
  operation: DurableOperationSummary,
  overrides: Partial<DurableOperationDetail> = {},
): DurableOperationDetail {
  return {
    summary: operation,
    baseHash: "base-hash",
    baseContent: "const before = true;\n",
    proposedContent: "const after = true;\n",
    proposedHash: "proposed-hash",
    patchText: null,
    result: null,
    ...overrides,
  };
}

export function quoteCommandArgument(argument: string): string {
  if (argument.length === 0) {
    return '""';
  }

  if (!/[\s"]/.test(argument)) {
    return argument;
  }

  const escaped = argument.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1");
  return `"${escaped}"`;
}

export function formatCommandDisplay(program: string, args: readonly string[]): string {
  return [program, ...args].map(quoteCommandArgument).join(" ");
}

export function makeCommand(overrides: Partial<DurableCommandSummary> = {}): DurableCommandSummary {
  const program = overrides.program ?? "pnpm";
  const argumentsList = overrides.arguments ?? ["test"];
  return {
    id: "cmd-1",
    runId: "run-1",
    modelRequestId: "req-1",
    checkpointSeq: 1,
    modelTurnIndex: 0,
    originKind: "native_tool_call",
    toolCallId: "call-cmd-1",
    actionIndex: 0,
    program,
    arguments: argumentsList,
    displayCommand: overrides.displayCommand ?? formatCommandDisplay(program, argumentsList),
    cwdRelative: ".",
    reason: "Run the test suite",
    riskLevel: "low",
    timeoutSeconds: 120,
    decisionState: "pending",
    executionState: "not_started",
    executionAttemptId: null,
    claimedAt: null,
    startedAt: null,
    finishedAt: null,
    cancelRequestedAt: null,
    exitCode: null,
    outputTruncated: false,
    stdout: null,
    stderr: null,
    unknownReason: null,
    acknowledgedAt: null,
    verificationState: "not_required",
    verificationOutcome: null,
    verificationFingerprint: null,
    preExecutionFingerprint: "fingerprint-before",
    verificationNote: null,
    verifiedAt: null,
    errorCode: null,
    errorMessage: null,
    runVersion: 4,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
    ...overrides,
  };
}

export function makeParser(overrides: Partial<ParsedTestSummary> = {}): ParsedTestSummary {
  return {
    framework: "vitest",
    passed: 3,
    failed: 0,
    ignored: 0,
    skipped: 0,
    failureNames: [],
    confidence: "high",
    parserVersion: "verification-parser-v1",
    truncatedInput: false,
    ...overrides,
  };
}

function classifyCommand(
  program: string,
  argumentsList: readonly string[],
): { kind: DurableCommandKind; confidence: DurableConfidence } {
  const base = program
    .toLowerCase()
    .replace(/^.*[\\/]/, "")
    .replace(/\.(exe|cmd|bat)$/i, "");
  const args = argumentsList.map((argument) => argument.toLowerCase());
  const positional = args.filter((argument) => !argument.startsWith("-"));

  if (["pnpm", "npm", "yarn", "bun"].includes(base)) {
    const index = args.findIndex((argument) => !argument.startsWith("-"));
    let command = index >= 0 ? args[index] : "";
    if (command === "run" || command === "exec" || command === "dlx") {
      command = args.slice(index + 1).find((argument) => !argument.startsWith("-")) ?? "";
    }
    if (command === "test" || command.startsWith("test:")) {
      return { kind: "test", confidence: "high" };
    }
    if (command === "build") {
      return { kind: "build", confidence: "high" };
    }
    if (command === "lint") {
      return { kind: "lint", confidence: "high" };
    }
    if (command === "typecheck" || command === "tsc") {
      return { kind: "typecheck", confidence: "high" };
    }
    if (command === "vitest" || command === "jest") {
      return { kind: "test", confidence: "high" };
    }
    return { kind: "unknown", confidence: "low" };
  }

  if (["vitest", "jest", "pytest", "py.test"].includes(base)) {
    return { kind: "test", confidence: "high" };
  }

  if (base === "cargo") {
    const command = positional[0] ?? "";
    if (command === "test") {
      return { kind: "test", confidence: "high" };
    }
    if (command === "build") {
      return { kind: "build", confidence: "high" };
    }
    if (command === "check" || command === "clippy") {
      return { kind: "lint", confidence: "high" };
    }
    return { kind: "unknown", confidence: "low" };
  }

  if (base === "tsc") {
    return { kind: "typecheck", confidence: "high" };
  }

  if (base === "eslint") {
    return { kind: "lint", confidence: "high" };
  }

  return { kind: "unknown", confidence: "low" };
}

function isQualifyingKind(kind: string, confidence: string): boolean {
  return (
    (kind === "test" || kind === "build" || kind === "lint" || kind === "typecheck") &&
    confidence !== "low"
  );
}

function isVerificationKind(kind: string): boolean {
  return kind === "test" || kind === "build" || kind === "lint" || kind === "typecheck";
}

function parseCommandOutput(output: string, truncated: boolean): ParsedTestSummary | null {
  if (!output.trim()) {
    return null;
  }

  const lines = output.split(/\r?\n/);
  const summaryLine = lines.find((line) => /^\s*Tests(?::)?\s+/.test(line));
  if (!summaryLine) {
    return null;
  }

  const readCount = (pattern: RegExp): number => {
    const match = pattern.exec(summaryLine);
    return match ? Number.parseInt(match[1], 10) : 0;
  };
  const passed = readCount(/(\d+)\s+passed/i);
  const failed = readCount(/(\d+)\s+failed/i);
  const ignored = readCount(/(\d+)\s+(?:ignored|todo)/i);
  const skipped = readCount(/(\d+)\s+skipped/i);
  if (passed + failed + ignored + skipped === 0) {
    return null;
  }

  const failureNames: string[] = [];
  for (const line of lines) {
    const match = /^\s*(?:FAIL|×|✕|✗|●)\s+(.+)$/.exec(line);
    if (match) {
      const name = match[1].trim();
      if (name && !failureNames.includes(name)) {
        failureNames.push(name);
      }
      if (failureNames.length >= 12) {
        break;
      }
    }
  }

  return {
    framework: "vitest",
    passed,
    failed,
    ignored,
    skipped,
    failureNames,
    confidence: truncated ? "low" : "high",
    parserVersion: "verification-parser-v1",
    truncatedInput: truncated,
  };
}

function headTailPreview(text: string): { head: string; tail: string } {
  if (text.length <= 512) {
    return { head: text, tail: text };
  }
  return { head: text.slice(0, 512), tail: text.slice(-512) };
}

export function makeReceipt(
  command: DurableCommandSummary,
  overrides: Partial<VerificationReceipt> = {},
  options: { workspaceFingerprint?: string | null } = {},
): VerificationReceipt {
  const classification = classifyCommand(command.program, command.arguments);
  const kind = overrides.kind ?? classification.kind;
  const kindConfidence = overrides.kindConfidence ?? classification.confidence;
  const executionState = overrides.executionState ?? command.executionState;
  const evidenceKind: DurableEvidenceKind =
    overrides.evidenceKind ??
    (command.executionState === "unknown" && command.verificationState === "verified"
      ? "user_attested"
      : executionState === "cancelled"
        ? "cancelled"
        : executionState === "timed_out"
          ? "timed_out"
          : executionState === "unknown"
            ? "unknown"
            : executionState === "succeeded" || executionState === "failed"
              ? "observed_exit"
              : "unknown");
  const exitCode =
    overrides.exitCode !== undefined
      ? overrides.exitCode
      : evidenceKind === "observed_exit"
        ? command.exitCode
        : null;
  const timedOut = overrides.timedOut ?? executionState === "timed_out";
  const cancelled = overrides.cancelled ?? executionState === "cancelled";
  const terminationConfirmed =
    overrides.terminationConfirmed ??
    (executionState === "succeeded" ||
      executionState === "failed" ||
      executionState === "timed_out");
  const finishedAt =
    overrides.finishedAt !== undefined
      ? overrides.finishedAt
      : (command.finishedAt ?? command.updatedAt);
  const startedAt =
    overrides.startedAt !== undefined
      ? overrides.startedAt
      : (command.startedAt ?? (finishedAt !== null ? finishedAt - 5_000 : null));
  const stdout = command.stdout ?? "";
  const stderr = command.stderr ?? "";
  const stdoutTruncated = overrides.stdoutTruncated ?? command.outputTruncated;
  const stderrTruncated = overrides.stderrTruncated ?? command.outputTruncated;
  const omittedOutput =
    overrides.omittedOutput ??
    Boolean(stdoutTruncated || stderrTruncated || command.outputTruncated);
  const parser =
    overrides.parser !== undefined
      ? overrides.parser
      : parseCommandOutput(`${stdout}\n${stderr}`, Boolean(stdoutTruncated || stderrTruncated));
  const fingerprintBefore =
    overrides.fingerprintBefore !== undefined
      ? overrides.fingerprintBefore
      : command.preExecutionFingerprint;
  const fingerprintAfter =
    overrides.fingerprintAfter !== undefined
      ? overrides.fingerprintAfter
      : executionState === "succeeded" || executionState === "failed"
        ? (options.workspaceFingerprint ?? null)
        : null;

  let computedFreshness: DurableFreshness = "unknown";
  let computedStaleReasons: string[] = [];
  if (evidenceKind === "user_attested") {
    computedStaleReasons = ["user_attested"];
  } else if (evidenceKind !== "observed_exit") {
    computedStaleReasons = [
      evidenceKind === "cancelled"
        ? "cancelled"
        : evidenceKind === "timed_out"
          ? "timed_out"
          : "outcome_unknown",
    ];
  } else if (!isQualifyingKind(kind, kindConfidence)) {
    computedStaleReasons = ["non_verification_command"];
  } else if (executionState !== "succeeded" || exitCode !== 0 || !terminationConfirmed) {
    computedStaleReasons = ["execution_not_successful"];
  } else if (!fingerprintAfter) {
    computedStaleReasons = ["fingerprint_unavailable"];
  } else if (options.workspaceFingerprint && fingerprintAfter !== options.workspaceFingerprint) {
    computedFreshness = "stale";
    computedStaleReasons = ["workspace_changed_since_verification"];
  } else if (!options.workspaceFingerprint) {
    computedFreshness = "unknown";
    computedStaleReasons = ["fingerprint_unavailable"];
  } else {
    computedFreshness = "fresh";
    computedStaleReasons = [];
  }

  const stdoutPreview = headTailPreview(stdout);
  const stderrPreview = headTailPreview(stderr);
  const freshness = overrides.freshness ?? computedFreshness;
  const staleReasons = overrides.staleReasons ?? computedStaleReasons;
  const durationMs =
    overrides.durationMs !== undefined
      ? overrides.durationMs
      : startedAt !== null && finishedAt !== null
        ? Math.max(0, finishedAt - startedAt)
        : null;

  return {
    commandId: command.id,
    runId: command.runId,
    modelRequestId: command.modelRequestId,
    checkpointSeq: command.checkpointSeq,
    modelTurnIndex: command.modelTurnIndex,
    toolCallId: command.toolCallId,
    originKind: command.originKind,
    executionAttemptId: command.executionAttemptId,
    commandDisplay:
      command.displayCommand || formatCommandDisplay(command.program, command.arguments),
    cwdRelative: command.cwdRelative,
    riskLevel: command.riskLevel,
    timeoutSeconds: command.timeoutSeconds,
    kind,
    kindConfidence,
    executionState,
    exitCode,
    terminationConfirmed,
    cancelled,
    timedOut,
    startedAt,
    finishedAt,
    durationMs,
    stdoutChars: stdout.length,
    stderrChars: stderr.length,
    stdoutTruncated,
    stderrTruncated,
    stdoutHead: stdoutPreview.head,
    stdoutTail: stdoutPreview.tail,
    stderrHead: stderrPreview.head,
    stderrTail: stderrPreview.tail,
    omittedOutput,
    outputPreviewVersion: "head-tail-v1",
    parser,
    fingerprintBefore,
    fingerprintAfter,
    fingerprintCoverage:
      fingerprintAfter && options.workspaceFingerprint ? "bounded" : "unavailable",
    freshness,
    staleReasons,
    evidenceKind,
    ...overrides,
  };
}

export function makeExecutionSummary(
  overrides: Partial<CompletionExecutionSummary> = {},
): CompletionExecutionSummary {
  return {
    succeededOperations: 0,
    failedOperations: 0,
    rejectedOperations: 0,
    unknownOperations: 0,
    succeededCommands: 0,
    failedCommands: 0,
    rejectedCommands: 0,
    timedOutCommands: 0,
    cancelledCommands: 0,
    unknownCommands: 0,
    attestedCommands: 0,
    ...overrides,
  };
}

export function makeCompletion(
  run: DurableAgentRun,
  overrides: Partial<CompletionAssessment> = {},
): CompletionAssessment {
  return {
    kind: "unverified",
    reportedSummary: run.summary ?? "",
    executionSummary: makeExecutionSummary(),
    verificationResults: [],
    staleReasons: [],
    blockers: [],
    assessedAt: run.updatedAt,
    runVersion: run.runVersion,
    checkpointSeq: run.checkpointSeq,
    workspaceFingerprintAtAssessment: run.workspaceFingerprint,
    fingerprintCoverage: run.workspaceFingerprint ? "bounded" : "unavailable",
    ...overrides,
  };
}

export function makeVerification(
  overrides: Partial<VerificationSummary> = {},
): VerificationSummary {
  const receipts =
    overrides.receipts ?? (overrides.currentReceipt ? [overrides.currentReceipt] : []);
  const sorted = [...receipts].sort((left, right) => {
    const timeDelta = (left.finishedAt ?? 0) - (right.finishedAt ?? 0);
    return timeDelta !== 0 ? timeDelta : left.commandId.localeCompare(right.commandId);
  });
  const currentReceipt =
    overrides.currentReceipt !== undefined
      ? overrides.currentReceipt
      : (sorted[sorted.length - 1] ?? null);
  return {
    status: "none",
    receipts,
    currentReceipt,
    staleReasons: [],
    ...overrides,
  };
}

function summarizeReceipts(receipts: VerificationReceipt[]): VerificationSummary {
  const chronological = [...receipts].sort((left, right) => {
    const timeDelta = (left.finishedAt ?? 0) - (right.finishedAt ?? 0);
    return timeDelta !== 0 ? timeDelta : left.commandId.localeCompare(right.commandId);
  });
  const bounded = chronological.slice(-20);
  if (bounded.length === 0) {
    return { status: "none", receipts: [], currentReceipt: null, staleReasons: [] };
  }

  const currentReceipt = bounded[bounded.length - 1] ?? null;
  const qualifying = bounded.filter((receipt) =>
    isQualifyingKind(receipt.kind, receipt.kindConfidence),
  );
  if (qualifying.length === 0) {
    return { status: "unverified", receipts: bounded, currentReceipt, staleReasons: [] };
  }

  const latest = qualifying[qualifying.length - 1]!;
  const freshSuccessExists = qualifying.some(
    (receipt) =>
      receipt.freshness === "fresh" &&
      receipt.evidenceKind === "observed_exit" &&
      receipt.executionState === "succeeded" &&
      receipt.exitCode === 0,
  );
  const observedExists = bounded.some(
    (receipt) =>
      receipt.evidenceKind === "observed_exit" ||
      receipt.evidenceKind === "timed_out" ||
      receipt.evidenceKind === "cancelled",
  );
  let status: DurableVerificationStatus = "unverified";
  if (latest.freshness === "stale") {
    status = "stale";
  } else if (
    latest.evidenceKind === "observed_exit" &&
    (latest.executionState === "failed" ||
      (latest.exitCode !== null && latest.exitCode !== undefined && latest.exitCode !== 0))
  ) {
    status = "failed";
  } else if (
    latest.freshness === "fresh" &&
    latest.evidenceKind === "observed_exit" &&
    latest.executionState === "succeeded" &&
    latest.exitCode === 0
  ) {
    status = "passed";
  } else if (freshSuccessExists || observedExists) {
    status = "partial";
  }

  return {
    status,
    receipts: bounded,
    currentReceipt,
    staleReasons: [...latest.staleReasons],
  };
}

function toVerificationResult(receipt: VerificationReceipt): CompletionVerificationResult {
  return {
    commandId: receipt.commandId,
    commandDisplay: receipt.commandDisplay,
    kind: receipt.kind,
    kindConfidence: receipt.kindConfidence,
    executionState: receipt.executionState,
    exitCode: receipt.exitCode,
    evidenceKind: receipt.evidenceKind,
    parser: receipt.parser,
    freshness: receipt.freshness,
    staleReasons: receipt.staleReasons,
    finishedAt: receipt.finishedAt,
  };
}

function assessRunCompletion(
  run: DurableAgentRun,
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
  receipts: VerificationReceipt[],
): CompletionAssessment {
  const summary: CompletionExecutionSummary = makeExecutionSummary();
  let pendingFileOperations = false;
  let activeFileOperations = false;
  for (const operation of operations) {
    if (operation.decisionState === "pending") {
      pendingFileOperations = true;
      continue;
    }
    if (operation.decisionState === "rejected") {
      summary.rejectedOperations += 1;
      continue;
    }
    if (operation.decisionState !== "approved") {
      activeFileOperations = true;
      continue;
    }
    switch (operation.executionState) {
      case "succeeded":
        summary.succeededOperations += 1;
        break;
      case "failed":
        summary.failedOperations += 1;
        break;
      case "unknown":
        summary.unknownOperations += 1;
        break;
      default:
        activeFileOperations = true;
        break;
    }
  }

  const receiptByCommand = new Map(receipts.map((receipt) => [receipt.commandId, receipt]));
  let pendingCommands = false;
  let activeCommands = false;
  let executionFailedCommand = false;
  let executionTimedOutCommand = false;
  let executionCancelledCommand = false;
  let unknownUnverifiedCommand = false;
  for (const command of commands) {
    const receipt = receiptByCommand.get(command.id);
    const attested =
      command.executionState === "unknown" &&
      (command.verificationState === "verified" || receipt?.evidenceKind === "user_attested");
    if (attested) {
      summary.attestedCommands += 1;
    }
    if (command.decisionState === "pending") {
      pendingCommands = true;
      continue;
    }
    if (command.decisionState === "rejected") {
      summary.rejectedCommands += 1;
      continue;
    }
    if (command.decisionState !== "approved") {
      activeCommands = true;
      continue;
    }
    switch (command.executionState) {
      case "succeeded":
        summary.succeededCommands += 1;
        break;
      case "failed":
        summary.failedCommands += 1;
        executionFailedCommand = true;
        break;
      case "timed_out":
        summary.timedOutCommands += 1;
        executionTimedOutCommand = true;
        break;
      case "cancelled":
        summary.cancelledCommands += 1;
        executionCancelledCommand = true;
        break;
      case "unknown":
        summary.unknownCommands += 1;
        if (!attested) {
          unknownUnverifiedCommand = true;
        }
        break;
      default:
        activeCommands = true;
        break;
    }
  }

  const freshSuccesses = receipts.filter(
    (receipt) =>
      isQualifyingKind(receipt.kind, receipt.kindConfidence) &&
      receipt.freshness === "fresh" &&
      receipt.executionState === "succeeded" &&
      receipt.exitCode === 0 &&
      receipt.evidenceKind === "observed_exit",
  );
  const failedVerificationExists = receipts.some(
    (receipt) =>
      isVerificationKind(receipt.kind) &&
      (receipt.executionState === "failed" ||
        (receipt.evidenceKind === "observed_exit" &&
          receipt.exitCode !== null &&
          receipt.exitCode !== undefined &&
          receipt.exitCode !== 0)),
  );
  const staleVerificationExists = receipts.some(
    (receipt) => isVerificationKind(receipt.kind) && receipt.freshness === "stale",
  );
  const attestedExists =
    summary.attestedCommands > 0 ||
    receipts.some((receipt) => receipt.evidenceKind === "user_attested");
  const latestFreshSuccessFinished = freshSuccesses.reduce<number | null>((latest, receipt) => {
    if (receipt.finishedAt === null) {
      return latest;
    }
    return latest === null || receipt.finishedAt > latest ? receipt.finishedAt : latest;
  }, null);
  const laterFailedOrStale = receipts.some(
    (receipt) =>
      latestFreshSuccessFinished !== null &&
      receipt.finishedAt !== null &&
      receipt.finishedAt > latestFreshSuccessFinished &&
      isVerificationKind(receipt.kind) &&
      (receipt.executionState === "failed" || receipt.freshness === "stale"),
  );
  const observedEvidence =
    summary.succeededOperations > 0 ||
    summary.succeededCommands > 0 ||
    receipts.some(
      (receipt) =>
        receipt.evidenceKind === "observed_exit" ||
        receipt.evidenceKind === "timed_out" ||
        receipt.evidenceKind === "cancelled",
    );
  const unresolvedBlockers =
    pendingFileOperations ||
    activeFileOperations ||
    summary.unknownOperations > 0 ||
    pendingCommands ||
    activeCommands ||
    unknownUnverifiedCommand;
  const offendingCommands =
    executionFailedCommand || executionTimedOutCommand || executionCancelledCommand;

  const blockers: string[] = [];
  if (pendingFileOperations) blockers.push("pending_file_operations");
  if (activeFileOperations) blockers.push("active_file_operations");
  if (summary.unknownOperations > 0) blockers.push("unknown_file_operations");
  if (summary.failedOperations > 0) blockers.push("failed_file_operations");
  if (pendingCommands) blockers.push("pending_commands");
  if (activeCommands) blockers.push("active_commands");
  if (executionFailedCommand) blockers.push("failed_commands");
  if (executionTimedOutCommand) blockers.push("timed_out_commands");
  if (executionCancelledCommand) blockers.push("cancelled_commands");
  if (unknownUnverifiedCommand) blockers.push("unknown_commands");
  if (attestedExists) blockers.push("user_attested_evidence");
  if (staleVerificationExists) blockers.push("stale_verification");
  if (laterFailedOrStale) blockers.push("later_failed_or_stale_verification");

  const staleReasons = [...new Set(receipts.flatMap((receipt) => receipt.staleReasons))];
  const verificationConfirmed =
    freshSuccesses.length > 0 &&
    !unresolvedBlockers &&
    summary.failedOperations === 0 &&
    !attestedExists &&
    !offendingCommands &&
    !laterFailedOrStale;
  let partiallyVerified = false;
  if (failedVerificationExists || staleVerificationExists) {
    partiallyVerified = true;
  } else if (
    observedEvidence &&
    (attestedExists ||
      summary.unknownOperations > 0 ||
      unknownUnverifiedCommand ||
      summary.failedOperations > 0 ||
      unresolvedBlockers ||
      offendingCommands)
  ) {
    partiallyVerified = true;
  } else {
    partiallyVerified = freshSuccesses.length > 0;
  }
  const executionConfirmed =
    summary.succeededOperations > 0 &&
    summary.failedOperations === 0 &&
    !unresolvedBlockers &&
    !executionFailedCommand &&
    !executionTimedOutCommand &&
    !executionCancelledCommand &&
    freshSuccesses.length === 0;

  const kind = verificationConfirmed
    ? "verification_confirmed"
    : partiallyVerified
      ? "partially_verified"
      : executionConfirmed
        ? "execution_confirmed"
        : "unverified";

  return {
    kind,
    reportedSummary: run.summary ?? "",
    executionSummary: summary,
    verificationResults: receipts.map(toVerificationResult),
    staleReasons,
    blockers,
    assessedAt: run.updatedAt,
    runVersion: run.runVersion,
    checkpointSeq: run.checkpointSeq,
    workspaceFingerprintAtAssessment: run.workspaceFingerprint,
    fingerprintCoverage: run.workspaceFingerprint ? "bounded" : "unavailable",
  };
}

export function makeCommandDetail(
  command: DurableCommandSummary,
  overrides: Partial<DurableCommandDetail> = {},
): DurableCommandDetail {
  return {
    summary: command,
    result: null,
    ...overrides,
  };
}

export function makeUserMessage(overrides: Partial<ChatMessageRecord> = {}): ChatMessageRecord {
  return {
    id: "message-user-1",
    chatId: CHAT_ID,
    role: "user",
    content: "Apply the requested change and verify it.",
    provider: null,
    modelId: null,
    status: "complete",
    error: null,
    attachments: [],
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
    ...overrides,
  };
}

export function createGate(): { promise: Promise<void>; release: () => void } {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });

  return { promise, release };
}

interface OperationExtras {
  baseHash?: string;
  baseContent?: string | null;
  proposedContent?: string | null;
  proposedHash?: string;
  patchText?: string | null;
  result?: Record<string, unknown> | null;
  reconcileOutcome?: "succeeded" | "failed";
}

interface CommandExtras {
  result?: Record<string, unknown> | null;
  receipt?: Partial<VerificationReceipt>;
}

export interface DurableMockBackendOptions {
  runs?: DurableAgentRun[];
  operations?: DurableOperationSummary[];
  operationExtras?: Record<string, OperationExtras>;
  commands?: DurableCommandSummary[];
  commandExtras?: Record<string, CommandExtras>;
  messages?: ChatMessageRecord[];
  commandExecuteOutcome?: "succeeded" | "timed_out";
  resumeSummary?: string;
  verificationFingerprint?: string;
  completion?: CompletionAssessment | null;
  verification?: VerificationSummary;
}

export interface MockCall {
  cmd: string;
  args: Record<string, unknown>;
}

interface MockErrorPayload {
  code: string;
  message: string;
}

const MOCK_MCP_TOOLS = [
  { name: "search_issues", description: "Finds issues by their text.", inputSchema: {} },
  { name: "create_issue", description: "Creates an issue.", inputSchema: {} },
];

class MockNativeError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

interface MockProblem {
  lastAt: number;
  count: number;
  version: string;
  kind: string;
  place: string;
  code: string;
}

export class DurableMockBackend {
  readonly project: Project = {
    id: PROJECT_ID,
    name: "Demo Project",
    rootPath: "C:\\demo\\project",
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
    lastOpenedAt: BASE_TIME,
  };
  readonly chat: ChatShell = {
    id: CHAT_ID,
    projectId: PROJECT_ID,
    title: "Durable agent chat",
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
  };

  readonly createdChats: ChatShell[] = [];
  runs: DurableAgentRun[];
  operations: DurableOperationSummary[];
  commands: DurableCommandSummary[];
  messages: ChatMessageRecord[];
  readonly calls: MockCall[] = [];
  dialogLanguage: string | null = null;
  /** An answer waits for this promise, so that a test can do something in the meantime. */
  beforeAnswer: Promise<void> | null = null;
  problems: MockProblem[] = [];
  mcpServers: Record<string, unknown>[] = [];
  skills: Record<string, unknown>[] = [];
  availableUpdate: { version: string; notes: string | null } | null = null;
  commandExecuteOutcome: "succeeded" | "timed_out";
  resumeSummary: string;
  verificationFingerprint: string;
  resumeGate: { promise: Promise<void>; release: () => void } | null = null;

  private readonly operationExtras = new Map<string, OperationExtras>();
  private readonly commandExtras = new Map<string, CommandExtras>();
  private readonly failures = new Map<string, MockErrorPayload>();
  private hasCompletionOverride = false;
  private completionOverride: CompletionAssessment | null = null;
  private hasVerificationOverride = false;
  private verificationOverride: VerificationSummary | undefined;
  private clock = BASE_TIME;

  constructor(options: DurableMockBackendOptions = {}) {
    this.runs = options.runs ?? [];
    this.operations = options.operations ?? [];
    this.commands = options.commands ?? [];
    this.messages = options.messages ?? [];
    this.commandExecuteOutcome = options.commandExecuteOutcome ?? "succeeded";
    this.resumeSummary =
      options.resumeSummary ?? "Applied the approved changes and verified the project.";
    this.verificationFingerprint = options.verificationFingerprint ?? "fingerprint-fresh-2";

    if ("completion" in options) {
      this.hasCompletionOverride = true;
      this.completionOverride = options.completion ? clone(options.completion) : null;
    }
    if (options.verification !== undefined) {
      this.hasVerificationOverride = true;
      this.verificationOverride = clone(options.verification);
    }

    for (const [id, extras] of Object.entries(options.operationExtras ?? {})) {
      this.operationExtras.set(id, { ...extras });
    }
    for (const [id, extras] of Object.entries(options.commandExtras ?? {})) {
      this.commandExtras.set(id, { ...extras });
    }
  }

  setCompletion(completion: CompletionAssessment | null): void {
    this.hasCompletionOverride = true;
    this.completionOverride = completion ? clone(completion) : null;
  }

  setVerification(verification: VerificationSummary | undefined): void {
    if (verification === undefined) {
      this.hasVerificationOverride = false;
      this.verificationOverride = undefined;
      return;
    }
    this.hasVerificationOverride = true;
    this.verificationOverride = clone(verification);
  }

  setCommandReceipt(id: string, receipt: Partial<VerificationReceipt> | null): void {
    const extras = this.commandExtras.get(id) ?? {};
    if (receipt === null) {
      delete extras.receipt;
    } else {
      extras.receipt = { ...receipt };
    }
    this.commandExtras.set(id, extras);
  }

  failNext(command: string, error: MockErrorPayload): void {
    this.failures.set(command, error);
  }

  callsFor(command: string): MockCall[] {
    return this.calls.filter((call) => call.cmd === command);
  }

  patchRun(id: string, patch: Partial<DurableAgentRun>): void {
    const index = this.runs.findIndex((run) => run.id === id);
    if (index < 0) {
      throw new Error(`Unknown run ${id}`);
    }
    this.runs[index] = { ...this.runs[index], ...patch, updatedAt: this.nextTime() };
  }

  patchOperation(id: string, patch: Partial<DurableOperationSummary>): void {
    const index = this.operations.findIndex((operation) => operation.id === id);
    if (index < 0) {
      throw new Error(`Unknown operation ${id}`);
    }
    this.operations[index] = { ...this.operations[index], ...patch, updatedAt: this.nextTime() };
    this.settleDecisions(this.operations[index].runId);
  }

  patchCommand(id: string, patch: Partial<DurableCommandSummary>): void {
    const index = this.commands.findIndex((command) => command.id === id);
    if (index < 0) {
      throw new Error(`Unknown command ${id}`);
    }
    this.commands[index] = { ...this.commands[index], ...patch, updatedAt: this.nextTime() };
    this.settleDecisions(this.commands[index].runId);
  }

  /** The native host moves a run on once none of its records is waiting for a decision. */
  private settleDecisions(runId: string): void {
    const undecided = [...this.operations, ...this.commands].some(
      (record) => record.runId === runId && record.decisionState === "pending",
    );
    const run = this.runs.find((candidate) => candidate.id === runId);

    if (run?.status === "awaiting_approval" && !undecided) {
      this.patchRun(runId, { status: "awaiting_operation_results" });
    }
  }

  async invoke(cmd: string, rawArgs: unknown): Promise<unknown> {
    const args = (rawArgs && typeof rawArgs === "object" ? rawArgs : {}) as Record<string, unknown>;
    this.calls.push({ cmd, args: clone(args) });

    const failure = this.failures.get(cmd);
    if (failure) {
      this.failures.delete(cmd);
      return { __klosterMockError: failure };
    }

    try {
      if (cmd === "stream_completion") {
        await this.beforeAnswer;
      }
      return await this.dispatch(cmd, args);
    } catch (error) {
      if (error instanceof MockNativeError) {
        return { __klosterMockError: { code: error.code, message: error.message } };
      }
      throw error;
    }
  }

  private async dispatch(cmd: string, args: Record<string, unknown>): Promise<unknown> {
    switch (cmd) {
      case "plugin:app|version":
        return "0.1.0";
      case "get_update_info":
        return { mode: "install", currentVersion: "0.1.0" };
      case "record_problem": {
        const { kind, place, code } = args as Pick<MockProblem, "kind" | "place" | "code">;
        this.problems.unshift({ lastAt: BASE_TIME, count: 1, version: "0.1.0", kind, place, code });
        return null;
      }
      case "get_problem_report":
        return {
          version: "0.1.0",
          system: "Windows 11 [64-bit]",
          architecture: "x86_64",
          package: "nsis",
          webView: "143.0.3650.96",
          problems: clone(this.problems),
        };
      case "clear_problems":
        this.problems = [];
        return null;
      case "check_for_update":
        return this.availableUpdate;
      case "set_interface_language":
        this.dialogLanguage = args.language as string;
        return null;
      case "list_mcp_servers":
        return clone(this.mcpServers);
      case "save_mcp_server": {
        const input = args.input as Record<string, unknown> & { secrets: { name: string }[] };
        const { secrets, ...rest } = input;
        const server = {
          ...rest,
          id: input.id ?? `server-${this.mcpServers.length + 1}`,
          secretNames: secrets.map((secret) => secret.name),
          enabled: true,
          tools: [],
          checkedAt: null,
        };
        this.mcpServers = [...this.mcpServers.filter((item) => item.id !== server.id), server];
        return clone(server);
      }
      case "check_mcp_server": {
        const server = this.mcpServers.find((item) => item.id === args.id);
        Object.assign(server ?? {}, { tools: clone(MOCK_MCP_TOOLS), checkedAt: BASE_TIME });
        return clone(server);
      }
      case "list_skills":
        return clone(this.skills);
      case "import_skills":
        this.skills = [
          {
            id: "skill-1",
            name: "code-review",
            description: "Use it when the user asks to review a change before a commit.",
            enabled: true,
            files: ["reference.md"],
            updatedAt: BASE_TIME,
          },
        ];
        return { added: ["code-review"], replaced: [], refused: [], skippedFiles: 1 };
      case "get_skill_instructions":
        return "Read the change twice.";
      case "list_projects":
        return [clone(this.project)];
      case "list_chats":
        return clone([this.chat, ...this.createdChats]).filter(
          (chat) => chat.projectId === args.projectId,
        );
      case "create_chat":
        return this.createChat(args);
      case "list_messages":
        return clone(this.messages.filter((message) => message.chatId === args.chatId));
      case "list_agent_runs":
      case "list_agent_steps":
      case "list_staged_changes":
      case "list_terminal_commands":
      case "list_ai_providers":
      case "search_messages":
        return [];
      case "list_provider_models":
        return {
          provider: args.provider,
          models: [],
          fetchedAt: BASE_TIME,
          fromCache: false,
        };
      case "list_durable_agent_runs":
        return clone(this.runs.filter((run) => run.chatId === args.chatId));
      case "get_durable_agent_run":
        return clone(this.requireRun(String(args.runId)));
      case "get_durable_run_timeline":
        return this.getRunTimeline(String(args.runId));
      case "list_durable_attention":
        return this.listAttention(String(args.projectId));
      case "cancel_agent_run":
        return this.cancelAgentRun(args);
      case "recover_agent_run":
        return this.recoverAgentRun(args);
      case "list_durable_operations":
        return clone(this.operations.filter((operation) => operation.runId === args.runId));
      case "list_durable_commands":
        return clone(this.commands.filter((command) => command.runId === args.runId));
      case "get_durable_operation":
        return this.getOperationDetail(String(args.operationId));
      case "get_durable_command":
        return this.getCommandDetail(String(args.commandId));
      case "approve_durable_operation":
        return this.approveOperation(args);
      case "reject_durable_operation":
        return this.rejectOperation(args);
      case "cancel_durable_operation":
        return this.cancelOperation(args);
      case "execute_durable_operation":
        return this.executeOperation(args);
      case "undo_durable_operation": {
        const operation = this.requireOperation(String(args.operationId));
        this.patchOperation(operation.id, { undoneAt: this.nextTime() });
        return this.getOperationDetail(operation.id);
      }
      case "read_project_rules":
        return null;
      case "export_chat":
        return true;
      case "approve_durable_command":
        return this.approveCommand(args);
      case "reject_durable_command":
        return this.rejectCommand(args);
      case "execute_durable_command":
        return this.executeCommand(args);
      case "cancel_durable_command":
        return this.cancelCommand(args);
      case "acknowledge_durable_command_unknown":
        return this.acknowledgeCommandUnknown(args);
      case "verify_durable_command_unknown":
        return this.verifyCommandUnknown(args);
      case "reconcile_unknown_file_operation":
        return this.reconcileOperation(args);
      case "resume_agent_run":
        return this.resumeAgentRun(args);
      case "get_durable_run_messages":
        return [];
      case "build_project_context_snapshot":
        return JSON.stringify({
          schemaVersion: 1,
          capturedAt: BASE_TIME,
          capturedBy: "native",
          workspaceFingerprint: `v2:${"a".repeat(64)}`,
          projectName: this.project.name,
          topLevelEntries: ["src/", "package.json"],
          manifests: {
            readme: false,
            git: false,
            packageJson: true,
            cargoToml: false,
            pyproject: false,
          },
          truncated: false,
          refreshReason: "initial",
        });
      case "stream_completion":
      case "stream_durable_completion":
        return this.streamCompletion(args, cmd === "stream_completion");
      case "commit_model_response":
        return this.commitModelResponse(args);
      case "append_message":
        return this.appendMessage(args);
      default:
        throw new MockNativeError("unhandled_mock_command", `Unhandled native command: ${cmd}`);
    }
  }

  private createChat(args: Record<string, unknown>): ChatShell {
    const now = this.nextTime();
    const chat: ChatShell = {
      id: `chat-${this.createdChats.length + 2}`,
      projectId: String(args.projectId),
      title: "New chat",
      createdAt: now,
      updatedAt: now,
    };
    this.createdChats.push(chat);
    return clone(chat);
  }

  private nextTime(): number {
    this.clock += 1_000;
    return this.clock;
  }

  private requireRun(id: string): DurableAgentRun {
    const run = this.runs.find((candidate) => candidate.id === id);
    if (!run) {
      throw new MockNativeError("durable_run_not_found", "The durable agent run no longer exists.");
    }
    return run;
  }

  private requireOperation(id: string): DurableOperationSummary {
    const operation = this.operations.find((candidate) => candidate.id === id);
    if (!operation) {
      throw new MockNativeError(
        "durable_operation_not_found",
        "The durable file operation no longer exists.",
      );
    }
    return operation;
  }

  private requireCommand(id: string): DurableCommandSummary {
    const command = this.commands.find((candidate) => candidate.id === id);
    if (!command) {
      throw new MockNativeError(
        "durable_command_not_found",
        "The durable command no longer exists.",
      );
    }
    return command;
  }

  private expectedVersion(current: number, expected: number, message: string): void {
    if (!Number.isFinite(expected) || current !== expected) {
      throw new MockNativeError("stale_run_version", message);
    }
  }

  private getOperationDetail(id: string): DurableOperationDetail {
    const operation = this.requireOperation(id);
    const extras = this.operationExtras.get(id) ?? {};
    return {
      summary: clone(operation),
      baseHash: extras.baseHash ?? "base-hash",
      baseContent: extras.baseContent ?? "const before = true;\n",
      proposedContent: extras.proposedContent ?? "const after = true;\n",
      proposedHash: extras.proposedHash ?? "proposed-hash",
      patchText: extras.patchText ?? null,
      result: extras.result ? clone(extras.result) : null,
    };
  }

  private getCommandDetail(id: string): DurableCommandDetail {
    const command = this.requireCommand(id);
    const extras = this.commandExtras.get(id) ?? {};
    return {
      summary: clone(command),
      result: extras.result ? clone(extras.result) : null,
    };
  }

  private setOperationResult(id: string, result: Record<string, unknown>): void {
    const extras = this.operationExtras.get(id) ?? {};
    this.operationExtras.set(id, { ...extras, result });
  }

  private setCommandResult(id: string, result: Record<string, unknown> | null): void {
    const extras = this.commandExtras.get(id) ?? {};
    this.commandExtras.set(id, { ...extras, result });
  }

  private approveOperation(args: Record<string, unknown>): DurableOperationDetail {
    const operation = this.requireOperation(String(args.operationId));
    this.expectedVersion(
      operation.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before the operation was approved.",
    );
    if (operation.decisionState !== "pending") {
      throw new MockNativeError(
        "operation_state_conflict",
        "The durable file operation is not awaiting approval.",
      );
    }
    this.patchOperation(operation.id, { decisionState: "approved" });
    return this.getOperationDetail(operation.id);
  }

  private rejectOperation(args: Record<string, unknown>): DurableOperationDetail {
    const operation = this.requireOperation(String(args.operationId));
    this.expectedVersion(
      operation.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before the operation was rejected.",
    );
    if (operation.decisionState !== "pending") {
      throw new MockNativeError(
        "operation_state_conflict",
        "The durable file operation is not awaiting approval.",
      );
    }
    this.patchOperation(operation.id, { decisionState: "rejected" });
    return this.getOperationDetail(operation.id);
  }

  private cancelOperation(args: Record<string, unknown>): DurableOperationDetail {
    const operation = this.requireOperation(String(args.operationId));
    this.expectedVersion(
      operation.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before the operation was cancelled.",
    );
    if (operation.decisionState === "cancelled") {
      return this.getOperationDetail(operation.id);
    }
    if (
      operation.executionState !== "not_started" ||
      (operation.decisionState !== "pending" && operation.decisionState !== "approved")
    ) {
      throw new MockNativeError(
        "operation_state_conflict",
        "The durable file operation cannot be cancelled from its current state.",
      );
    }
    this.patchOperation(operation.id, {
      decisionState: "cancelled",
      executionState: "not_required",
      errorCode: "operation_cancelled",
      errorMessage: "The proposed file operation was cancelled by the user.",
    });
    return this.getOperationDetail(operation.id);
  }

  private cancelAgentRun(args: Record<string, unknown>): DurableAgentRun {
    const run = this.requireRun(String(args.runId));
    this.expectedVersion(
      run.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before cancellation was requested.",
    );
    if (["completed", "failed", "cancelled"].includes(run.status)) {
      return clone(run);
    }
    const now = this.nextTime();
    for (const operation of this.operations) {
      if (
        operation.runId === run.id &&
        operation.decisionState === "approved" &&
        operation.executionState === "not_started"
      ) {
        this.patchOperation(operation.id, {
          decisionState: "cancelled",
          executionState: "not_required",
          errorCode: "operation_cancelled",
          errorMessage: "The proposed file operation was cancelled by the user.",
          finishedAt: now,
        });
      }
    }
    this.patchRun(run.id, {
      status: "cancelled",
      cancelRequestedAt: now,
      leaseOwner: null,
      leaseExpiresAt: null,
      error: null,
      errorCode: null,
      runVersion: run.runVersion + 1,
    });
    return clone(this.requireRun(run.id));
  }

  private recoverAgentRun(args: Record<string, unknown>): DurableAgentRun {
    const run = this.requireRun(String(args.runId));
    if (["completed", "failed", "cancelled"].includes(run.status)) {
      return clone(run);
    }
    const activeLease = run.leaseExpiresAt !== null && run.leaseExpiresAt > Date.now();
    if (activeLease || run.status === "interrupted") {
      return clone(run);
    }
    if (
      !["created", "planning", "executing_model", "executing_tools", "resuming"].includes(
        run.status,
      )
    ) {
      return clone(run);
    }
    this.patchRun(run.id, {
      status: "interrupted",
      leaseOwner: null,
      leaseExpiresAt: null,
      error: run.error ?? "The run was interrupted after its lease expired.",
      errorCode: run.errorCode ?? "lease_expired",
      runVersion: run.runVersion + 1,
    });
    return clone(this.requireRun(run.id));
  }

  private executeOperation(args: Record<string, unknown>): DurableOperationExecutionResult {
    const operation = this.requireOperation(String(args.operationId));
    this.expectedVersion(
      operation.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before the operation was executed.",
    );
    if (operation.decisionState !== "approved") {
      throw new MockNativeError(
        "operation_not_approved",
        "The durable file operation has not been approved for execution.",
      );
    }
    if (operation.executionState !== "not_started") {
      throw new MockNativeError(
        "operation_state_conflict",
        "The durable file operation cannot be executed from its current state.",
      );
    }

    const now = this.nextTime();
    this.patchOperation(operation.id, {
      executionState: "succeeded",
      finishedAt: now,
      errorCode: null,
      errorMessage: null,
    });
    this.setOperationResult(operation.id, {
      ok: true,
      applied: true,
      relativePath: operation.relativePath,
      changeKind: operation.changeKind,
    });

    return {
      operation: this.getOperationDetail(operation.id),
      applied: true,
      outcome: "succeeded",
      errorCode: null,
      error: null,
    };
  }

  private reconcileOperation(args: Record<string, unknown>): DurableOperationExecutionResult {
    const operation = this.requireOperation(String(args.operationId));
    this.expectedVersion(
      operation.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before the file operation was reconciled.",
    );
    if (operation.executionState !== "unknown") {
      throw new MockNativeError(
        "operation_state_conflict",
        "Only an unknown file operation can be reconciled.",
      );
    }

    const now = this.nextTime();
    const extras = this.operationExtras.get(operation.id) ?? {};
    if (extras.reconcileOutcome === "failed") {
      this.patchOperation(operation.id, {
        executionState: "failed",
        finishedAt: now,
        errorCode: "operation_not_applied",
        errorMessage:
          "The desired file state was not present; the operation was not applied and will not be retried.",
      });
      this.setOperationResult(operation.id, {
        ok: false,
        applied: false,
        outcome: "failed",
        relativePath: operation.relativePath,
        changeKind: operation.changeKind,
        errorCode: "operation_not_applied",
      });
      return {
        operation: this.getOperationDetail(operation.id),
        applied: false,
        outcome: "failed",
        errorCode: "operation_not_applied",
        error:
          "The desired file state was not present; the operation was not applied and will not be retried.",
      };
    }

    this.patchOperation(operation.id, {
      executionState: "succeeded",
      finishedAt: now,
      errorCode: null,
      errorMessage: null,
    });
    this.setOperationResult(operation.id, {
      ok: true,
      applied: true,
      relativePath: operation.relativePath,
      changeKind: operation.changeKind,
    });
    return {
      operation: this.getOperationDetail(operation.id),
      applied: true,
      outcome: "succeeded",
      errorCode: null,
      error: null,
    };
  }

  private approveCommand(args: Record<string, unknown>): DurableCommandDetail {
    const command = this.requireCommand(String(args.commandId));
    this.expectedVersion(
      command.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before the command was approved.",
    );
    if (command.decisionState !== "pending") {
      throw new MockNativeError(
        "command_state_conflict",
        "The durable command is not awaiting approval.",
      );
    }
    this.patchCommand(command.id, { decisionState: "approved" });
    return this.getCommandDetail(command.id);
  }

  private rejectCommand(args: Record<string, unknown>): DurableCommandDetail {
    const command = this.requireCommand(String(args.commandId));
    this.expectedVersion(
      command.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before the command was rejected.",
    );
    if (command.decisionState !== "pending") {
      throw new MockNativeError(
        "command_state_conflict",
        "The durable command is not awaiting approval.",
      );
    }
    this.patchCommand(command.id, {
      decisionState: "rejected",
      executionState: "not_required",
    });
    return this.getCommandDetail(command.id);
  }

  private executeCommand(args: Record<string, unknown>): DurableCommandDetail {
    const command = this.requireCommand(String(args.commandId));
    this.expectedVersion(
      command.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before the command was claimed.",
    );
    if (command.decisionState !== "approved") {
      throw new MockNativeError(
        "command_not_approved",
        "The durable command has not been approved for execution.",
      );
    }
    if (command.executionState !== "not_started") {
      throw new MockNativeError(
        "command_state_conflict",
        "The durable command cannot be executed from its current state.",
      );
    }

    const now = this.nextTime();

    if (this.commandExecuteOutcome === "timed_out") {
      const message = `Command '${command.program}' timed out after ${command.timeoutSeconds}s.`;
      this.patchCommand(command.id, {
        executionState: "timed_out",
        exitCode: null,
        stdout: "partial output before timeout",
        stderr: null,
        errorCode: "command_timed_out",
        errorMessage: message,
        finishedAt: now,
      });
      this.setCommandResult(command.id, {
        ok: false,
        timedOut: true,
        exitCode: null,
        errorCode: "command_timed_out",
      });
      return this.getCommandDetail(command.id);
    }

    const stdout = `> ${command.program} ${command.arguments.join(" ")}\nall checks passed`;
    this.patchCommand(command.id, {
      executionState: "succeeded",
      exitCode: 0,
      stdout,
      stderr: null,
      errorCode: null,
      errorMessage: null,
      outputTruncated: false,
      finishedAt: now,
    });
    this.setCommandResult(command.id, { ok: true, exitCode: 0, stdout });
    return this.getCommandDetail(command.id);
  }

  private cancelCommand(args: Record<string, unknown>): DurableCommandDetail {
    const command = this.requireCommand(String(args.commandId));
    this.expectedVersion(
      command.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before command cancellation was requested.",
    );
    const now = this.nextTime();

    if (
      command.decisionState === "approved" &&
      ["claimed", "starting", "running"].includes(command.executionState)
    ) {
      const acknowledgedDetail: DurableCommandDetail = {
        summary: {
          ...clone(command),
          cancelRequestedAt: now,
          updatedAt: now,
        },
        result: clone(this.commandExtras.get(command.id)?.result ?? null),
      };
      this.patchCommand(command.id, {
        cancelRequestedAt: now,
        executionState: "cancelled",
        exitCode: null,
        errorCode: "command_cancelled",
        errorMessage: "The command was cancelled by the user.",
        finishedAt: now,
      });
      this.setCommandResult(command.id, {
        ok: false,
        cancelled: true,
        exitCode: null,
        errorCode: "command_cancelled",
      });
      return acknowledgedDetail;
    }

    if (command.decisionState === "approved" && command.executionState === "not_started") {
      this.patchCommand(command.id, {
        decisionState: "cancelled",
        executionState: "not_required",
        errorCode: "command_cancelled",
        errorMessage: "The proposed terminal command was cancelled by the user.",
      });
      return this.getCommandDetail(command.id);
    }

    throw new MockNativeError(
      "command_state_conflict",
      "The durable command can no longer be cancelled from its current state.",
    );
  }

  private acknowledgeCommandUnknown(args: Record<string, unknown>): DurableCommandDetail {
    const command = this.requireCommand(String(args.commandId));
    this.expectedVersion(
      command.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before the command acknowledgement was recorded.",
    );
    if (command.executionState !== "unknown") {
      throw new MockNativeError(
        "command_state_conflict",
        "Only commands with an unknown outcome can be acknowledged.",
      );
    }
    if (command.acknowledgedAt === null) {
      this.patchCommand(command.id, { acknowledgedAt: this.nextTime() });
    }
    return this.getCommandDetail(command.id);
  }

  private verifyCommandUnknown(args: Record<string, unknown>): DurableCommandDetail {
    const command = this.requireCommand(String(args.commandId));
    this.expectedVersion(
      command.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before the command verification was recorded.",
    );
    if (command.executionState !== "unknown") {
      throw new MockNativeError(
        "command_state_conflict",
        "Only commands with an unknown outcome can be verified.",
      );
    }
    if (command.acknowledgedAt === null) {
      throw new MockNativeError(
        "command_acknowledgement_required",
        "The unknown command outcome must be acknowledged before verification.",
      );
    }

    const outcome = String(args.outcome);
    if (!["completed", "not_applied", "partial", "unresolved"].includes(outcome)) {
      throw new MockNativeError(
        "invalid_verification_outcome",
        "The verification outcome must be completed, not_applied, partial, or unresolved.",
      );
    }

    const note = typeof args.note === "string" && args.note.trim() ? args.note.trim() : null;
    const outcomeDescription =
      outcome === "completed"
        ? "the command completed"
        : outcome === "not_applied"
          ? "the command did not run"
          : outcome === "partial"
            ? "the command partially completed"
            : "the command outcome remains unresolved";
    const freshFingerprint = this.verificationFingerprint;
    const now = this.nextTime();

    if (outcome === "partial" || outcome === "unresolved") {
      this.patchCommand(command.id, {
        verificationState: "required",
        verificationOutcome: outcome as DurableCommandVerificationOutcome,
        verificationFingerprint: freshFingerprint,
        verificationNote: note,
        verifiedAt: null,
      });
      return this.getCommandDetail(command.id);
    }

    const errorMessage = `The command execution outcome is unknown and no exit code was observed. The user attested that ${outcomeDescription}. The verification fingerprint is a fresh workspace snapshot. This is a user attestation only; the process exit status and side effects outside the workspace fingerprint cannot be verified.`;

    this.patchCommand(command.id, {
      verificationState: "verified",
      verificationOutcome: outcome as DurableCommandVerificationOutcome,
      verificationFingerprint: freshFingerprint,
      verificationNote: note,
      verifiedAt: now,
      errorCode: "command_outcome_user_attested",
      errorMessage,
    });
    this.setCommandResult(command.id, {
      ok: outcome === "completed",
      userAttested: true,
      verificationOutcome: outcome,
      observedExitCode: null,
      verificationFingerprint: freshFingerprint,
      fingerprintChanged: command.preExecutionFingerprint !== freshFingerprint,
      ...(note ? { verificationNote: note } : {}),
    });
    return this.getCommandDetail(command.id);
  }

  private getRunTimeline(runId: string): DurableRunTimeline {
    const run = this.requireRun(runId);
    const operations = this.operations.filter((operation) => operation.runId === runId);
    const commands = this.commands.filter((command) => command.runId === runId);
    const plan = Array.isArray(run.plan)
      ? run.plan.filter((step): step is string => typeof step === "string")
      : null;
    const pendingApprovals =
      operations.filter((operation) => operation.decisionState === "pending").length +
      commands.filter((command) => command.decisionState === "pending").length;
    const pendingExecutions =
      operations.filter(
        (operation) =>
          operation.decisionState === "approved" && operation.executionState === "not_started",
      ).length +
      commands.filter(
        (command) =>
          command.decisionState === "approved" && command.executionState === "not_started",
      ).length;
    const unknownCount =
      operations.filter((operation) => operation.executionState === "unknown").length +
      commands.filter(
        (command) =>
          command.executionState === "unknown" && command.verificationState !== "verified",
      ).length;
    const activity: DurableRunTimeline["activity"] = [];
    if (run.planRecorded || (plan && plan.length > 0)) {
      activity.push({
        id: `plan:${run.id}`,
        kind: "plan",
        title: "Recorded plan",
        detail: plan && plan.length > 0 ? plan.join("; ") : null,
        status: "info",
        timestamp: run.updatedAt,
      });
    }
    for (const operation of operations) {
      activity.push({
        id: `operation:${operation.id}`,
        kind: "file_operation",
        title: `${operation.changeKind.charAt(0).toUpperCase()}${operation.changeKind.slice(1)} ${operation.relativePath}`,
        detail: operation.errorMessage,
        status:
          operation.executionState === "unknown" || operation.errorCode
            ? "error"
            : operation.executionState === "not_started"
              ? "pending"
              : "ok",
        timestamp: operation.updatedAt,
      });
    }
    for (const command of commands) {
      activity.push({
        id: `command:${command.id}`,
        kind: "command",
        title: `Run ${command.program} ${command.arguments.join(" ")}`.trim(),
        detail: command.exitCode === null ? "Outcome unknown" : `Exit code ${command.exitCode}`,
        status:
          command.executionState === "unknown" || command.errorCode
            ? "error"
            : command.executionState === "not_started"
              ? "pending"
              : "ok",
        timestamp: command.updatedAt,
      });
    }
    if (run.error) {
      activity.push({
        id: `status:${run.id}`,
        kind: "status",
        title: run.status,
        detail: run.error,
        status: run.errorCode === "step_limit_reached" ? "warning" : "error",
        timestamp: run.updatedAt,
      });
    }
    const receipts: VerificationReceipt[] = [];
    for (const command of commands) {
      const extras = this.commandExtras.get(command.id) ?? {};
      const terminalExecution = [
        "succeeded",
        "failed",
        "timed_out",
        "cancelled",
        "unknown",
      ].includes(command.executionState);
      if (extras.receipt !== undefined || terminalExecution) {
        receipts.push(
          makeReceipt(command, extras.receipt ?? {}, {
            workspaceFingerprint: run.workspaceFingerprint,
          }),
        );
      }
    }
    const verification: VerificationSummary = this.hasVerificationOverride
      ? clone(this.verificationOverride as VerificationSummary)
      : summarizeReceipts(receipts);
    const assessmentReceipts =
      this.hasVerificationOverride &&
      this.verificationOverride &&
      Array.isArray(this.verificationOverride.receipts) &&
      this.verificationOverride.receipts.length > 0
        ? this.verificationOverride.receipts
        : receipts;
    const completion: CompletionAssessment | null = this.hasCompletionOverride
      ? this.completionOverride
        ? clone(this.completionOverride)
        : null
      : run.status === "completed"
        ? assessRunCompletion(run, operations, commands, assessmentReceipts)
        : null;
    return {
      run: clone(run),
      plan,
      planRevisions:
        plan && plan.length > 0
          ? [
              {
                seq: 1,
                recordedAt: run.updatedAt,
                steps: plan,
                replaced: false,
              },
            ]
          : [],
      checkpoints: [],
      activity: activity.slice(-100),
      pending: {
        pendingApprovals,
        pendingExecutions,
        unknownCount,
        interrupted: run.status === "interrupted",
      },
      limits: run.loopLimits,
      completion,
      verification,
    };
  }

  private listAttention(projectId: string): DurableAttentionSummary[] {
    if (projectId !== PROJECT_ID) {
      return [];
    }
    const activeStatuses = new Set([
      "created",
      "planning",
      "executing_model",
      "executing_tools",
      "awaiting_approval",
      "awaiting_operation_results",
      "resuming",
      "interrupted",
    ]);
    return this.runs
      .filter((run) => run.projectId === projectId)
      .map((run) => {
        const timeline = this.getRunTimeline(run.id);
        const unresolvedTerminal =
          !activeStatuses.has(run.status) &&
          (timeline.pending.pendingApprovals > 0 ||
            timeline.pending.pendingExecutions > 0 ||
            timeline.pending.unknownCount > 0);
        const notConfirmed =
          run.status === "completed" &&
          (["unverified", "partially_verified"].includes(timeline.completion?.kind ?? "") ||
            ["failed", "stale", "partial"].includes(timeline.verification.status));
        if (!activeStatuses.has(run.status) && !unresolvedTerminal && !notConfirmed) {
          return null;
        }
        return {
          chatId: run.chatId,
          runId: run.id,
          status: run.status,
          pendingApprovals: timeline.pending.pendingApprovals,
          pendingExecutions: timeline.pending.pendingExecutions,
          unknownCount: timeline.pending.unknownCount,
          interrupted: run.status === "interrupted",
          updatedAt: run.updatedAt,
        };
      })
      .filter((summary): summary is DurableAttentionSummary => summary !== null)
      .sort((left, right) => right.updatedAt - left.updatedAt);
  }

  private async resumeAgentRun(args: Record<string, unknown>) {
    const run = this.requireRun(String(args.runId));
    this.expectedVersion(
      run.runVersion,
      Number(args.expectedRunVersion),
      "The durable run changed before resume was admitted.",
    );
    if (!["awaiting_operation_results", "interrupted"].includes(run.status)) {
      throw new MockNativeError(
        "invalid_durable_state",
        "The durable run is not in a resumable state.",
      );
    }

    const gate = this.resumeGate;
    if (gate) {
      await gate.promise;
    }

    const now = this.nextTime();
    const leaseEpoch = run.leaseEpoch + 1;
    const runVersion = run.runVersion + 1;
    const resumedRun: DurableAgentRun = {
      ...clone(run),
      status: "executing_model",
      leaseOwner: "lease-owner-1",
      leaseEpoch,
      leaseExpiresAt: now + 60_000,
      runVersion,
      error: null,
      errorCode: null,
      updatedAt: now,
    };
    this.patchRun(run.id, resumedRun);

    return {
      run: resumedRun,
      leaseToken: {
        runId: run.id,
        leaseOwner: "lease-owner-1",
        leaseEpoch,
        runVersion,
        leaseExpiresAt: now + 60_000,
      },
      attempt: {
        id: "attempt-resume-1",
        runId: run.id,
        modelTurnIndex: run.checkpointSeq,
        attemptNumber: 1,
        retryOfAttemptId: null,
        status: "in_flight",
        clientRequestId: "client-request-1",
        providerRequestId: null,
        requestHash: "request-hash",
        response: null,
        errorCode: null,
        errorMessage: null,
        createdAt: now,
        startedAt: now,
        finishedAt: null,
      },
    };
  }

  private streamCompletion(args: Record<string, unknown>, plainText: boolean) {
    const request = (args.request ?? {}) as Record<string, unknown>;
    const text = plainText
      ? this.resumeSummary
      : JSON.stringify({ action: "finish", summary: this.resumeSummary });
    return {
      provider: request.provider,
      model: request.model,
      events: [
        { type: "text_delta", text },
        { type: "completed", stopReason: "end_turn", toolCalls: [] },
      ],
    };
  }

  private commitModelResponse(args: Record<string, unknown>) {
    const input = (args.input ?? {}) as Record<string, unknown>;
    const token = (input.token ?? {}) as { runId?: unknown };
    const run = typeof token.runId === "string" ? this.requireRun(token.runId) : this.runs[0];

    if (!run) {
      throw new MockNativeError("durable_run_not_found", "The durable agent run no longer exists.");
    }

    const jsonAction = (input.jsonAction ?? null) as { summary?: unknown } | null;
    const summary =
      jsonAction && typeof jsonAction.summary === "string" && jsonAction.summary.trim().length > 0
        ? jsonAction.summary.trim()
        : this.resumeSummary;
    const now = this.nextTime();

    this.patchRun(run.id, {
      status: "completed",
      summary,
      error: null,
      errorCode: null,
      stepsUsed: run.stepsUsed + 1,
      runVersion: run.runVersion + 1,
      checkpointSeq: run.checkpointSeq + 1,
    });
    const updated = clone(this.requireRun(run.id));
    const toolCalls = Array.isArray(input.toolCalls) ? input.toolCalls : [];

    return {
      run: updated,
      attempt: {
        id: String(input.modelRequestId ?? "attempt-resume-1"),
        runId: run.id,
        modelTurnIndex: run.checkpointSeq,
        attemptNumber: 1,
        retryOfAttemptId: null,
        status: "succeeded",
        clientRequestId: "client-request-1",
        providerRequestId: "provider-request-1",
        requestHash: "request-hash",
        response: { text: input.responseExcerpt ?? "" },
        errorCode: null,
        errorMessage: null,
        createdAt: now,
        startedAt: now,
        finishedAt: now,
      },
      checkpoint: {
        runId: run.id,
        seq: updated.checkpointSeq,
        checkpointKind: "model_response",
        modelTurnIndex: run.checkpointSeq,
        modelRequestId: String(input.modelRequestId ?? "req-1"),
        assistantMessageId: null,
        responseOutcome: String(input.responseOutcome ?? "json_finish_action"),
        stateAfter: "completed",
        toolCallCount: toolCalls.length,
        responseExcerpt: String(input.responseExcerpt ?? ""),
        errorCode: null,
        precommittedResults: null,
        createdAt: now,
      },
      leaseToken: null,
      precommittedResults: null,
    };
  }

  private appendMessage(args: Record<string, unknown>): ChatMessageRecord {
    const now = this.nextTime();
    const record: ChatMessageRecord = {
      id: `message-${this.messages.length + 1}`,
      chatId: String(args.chatId),
      role: args.role === "assistant" ? "assistant" : "user",
      content: String(args.content ?? ""),
      provider: typeof args.provider === "string" ? args.provider : null,
      modelId: typeof args.modelId === "string" ? args.modelId : null,
      status: args.status === "cancelled" || args.status === "error" ? args.status : "complete",
      error: typeof args.error === "string" ? args.error : null,
      errorCode: typeof args.errorCode === "string" ? args.errorCode : null,
      attachments: Array.isArray(args.attachments)
        ? clone(args.attachments as ChatMessageRecord["attachments"])
        : [],
      createdAt: now,
      updatedAt: now,
    };
    this.messages.push(record);
    return clone(record);
  }
}

export function installDurableMockInitScript(): void {
  type MockWindow = Window & {
    __TAURI_INTERNALS__?: Record<string, unknown>;
    __TAURI_EVENT_PLUGIN_INTERNALS__?: Record<string, unknown>;
    __klosterMockInvoke?: (cmd: string, args: unknown) => Promise<unknown>;
  };

  const mockWindow = window as MockWindow;
  const callbacks = new Map<number, (data: unknown) => void>();
  let nextCallbackId = 1;

  const unregisterCallback = (id: number) => {
    callbacks.delete(id);
  };

  const runCallback = (id: number, data: unknown) => {
    const callback = callbacks.get(id);
    if (callback) {
      callback(data);
    }
  };

  const transformCallback = (callback: (data: unknown) => void, once = false) => {
    const id = nextCallbackId;
    nextCallbackId += 1;
    callbacks.set(id, (data) => {
      if (once) {
        unregisterCallback(id);
      }
      if (typeof callback === "function") {
        callback(data);
      }
    });
    return id;
  };

  const callBridge = async (cmd: string, args: unknown) => {
    const bridge = mockWindow.__klosterMockInvoke;
    if (typeof bridge !== "function") {
      throw new Error("E2E native mock bridge is unavailable.");
    }
    const response = await bridge(cmd, args);
    if (response && typeof response === "object" && "__klosterMockError" in response) {
      throw (response as { __klosterMockError: unknown }).__klosterMockError;
    }
    return response;
  };

  const invoke = async (cmd: string, rawArgs?: Record<string, unknown>) => {
    if (cmd === "stream_completion" || cmd === "stream_durable_completion") {
      const channel = rawArgs?.onEvent as { id?: unknown } | undefined;
      const channelId = channel && typeof channel.id === "number" ? channel.id : null;
      const response = (await callBridge(cmd, {
        requestId: rawArgs?.requestId,
        request: rawArgs?.request,
      })) as { events?: unknown[] } | null;
      const events = Array.isArray(response?.events) ? response.events : [];
      if (channelId !== null) {
        let index = 0;
        for (const event of events) {
          runCallback(channelId, { index, message: event });
          index += 1;
        }
        runCallback(channelId, { index, end: true });
      }
      return null;
    }

    const plainArgs = rawArgs ? JSON.parse(JSON.stringify(rawArgs)) : {};
    return callBridge(cmd, plainArgs);
  };

  mockWindow.__TAURI_INTERNALS__ = {
    invoke,
    transformCallback,
    unregisterCallback,
    runCallback,
    callbacks,
    convertFileSrc: (path: string) => path,
    metadata: {
      currentWindow: { label: "main" },
      currentWebview: { windowLabel: "main", label: "main" },
    },
  };
  mockWindow.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
    unregisterListener: (_event: string, id: number) => unregisterCallback(id),
  };

  window.localStorage.setItem(
    "kloster.ui.v1",
    JSON.stringify({
      state: {
        sidebarCollapsed: false,
        rightPanelOpen: true,
        rightPanelTab: "workflow",
        composerMode: "agent",
        reduceMotion: false,
        activeProjectId: "project-1",
        activeChatId: "chat-1",
        selectedModel: null,
        setupDone: true,
      },
      version: 0,
    }),
  );
}

export interface DurableWorkspaceLayout {
  rightPanelOpen?: boolean;
  rightPanelTab?: "context" | "changes" | "commands" | "workflow" | "git";
  composerMode?: "ask" | "agent" | "edit";
  activeChatId?: string | null;
  selectedModel?: { provider: string; model: string; displayName: string } | null;
  language?: "en" | "ru" | "uz";
  setupDone?: boolean;
}

export async function openDurableWorkspace(
  page: Page,
  backend: DurableMockBackend,
  layout: DurableWorkspaceLayout = {},
): Promise<void> {
  await page.exposeFunction("__klosterMockInvoke", async (cmd: string, args: unknown) => {
    try {
      return await backend.invoke(cmd, args);
    } catch (error) {
      return {
        __klosterMockError: {
          code: "mock_bridge_error",
          message: error instanceof Error ? error.message : String(error),
        },
      };
    }
  });
  await page.addInitScript(installDurableMockInitScript);
  await page.addInitScript((overrides: DurableWorkspaceLayout) => {
    const raw = window.localStorage.getItem("kloster.ui.v1");
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw) as {
      state: Record<string, unknown>;
      version: number;
    };
    parsed.state = {
      ...parsed.state,
      rightPanelOpen: overrides.rightPanelOpen ?? false,
      rightPanelTab: overrides.rightPanelTab ?? "context",
      composerMode: overrides.composerMode ?? parsed.state.composerMode ?? "agent",
      activeChatId:
        overrides.activeChatId === undefined ? parsed.state.activeChatId : overrides.activeChatId,
      selectedModel: overrides.selectedModel ?? parsed.state.selectedModel,
      language: overrides.language ?? parsed.state.language,
      setupDone: overrides.setupDone ?? parsed.state.setupDone,
    };
    window.localStorage.setItem("kloster.ui.v1", JSON.stringify(parsed));
  }, layout);
  await page.goto("/");
}

export async function openDurableWorkflow(page: Page, backend: DurableMockBackend): Promise<void> {
  await openDurableWorkspace(page, backend, {
    rightPanelOpen: true,
    rightPanelTab: "workflow",
  });
}
