import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  collectResumeBlockers,
  hasActiveWorkflowRecords,
  isActiveCommandExecution,
  isActiveOperationExecution,
  isBlockingDurableRunStatus,
  isTerminalDurableRunStatus,
  mergeCommandSummary,
  mergeDurableRunSummary,
  mergeOperationSummary,
  shouldPollDurableRunTimeline,
  workflowRefetchInterval,
} from "@/components/durable/workflow-state";
import {
  durableWorkflowKeys,
  invalidateDurableWorkflow,
  useDurableCommandDetail,
  useDurableOperationDetail,
  useDurableRuns,
  useDurableRunWorkflow,
} from "@/hooks/use-durable-workflow";
import { useDurableAttention } from "@/hooks/use-durable-attention";
import {
  mergeDurableRunIntoCache,
  useActiveDurableRun,
} from "@/hooks/use-active-durable-run";
import { useDurableRunTimeline } from "@/hooks/use-durable-run-timeline";
import type {
  CompletionAssessment,
  DurableAgentRun,
  DurableAttentionSummary,
  DurableCommandDetail,
  DurableCommandSummary,
  DurableOperationDetail,
  DurableOperationSummary,
  DurableRunTimeline,
  VerificationReceipt,
} from "@/types/durable-agent";

const mocks = vi.hoisted(() => ({
  listDurableOperations: vi.fn(),
  listDurableCommands: vi.fn(),
  getDurableOperation: vi.fn(),
  getDurableCommand: vi.fn(),
  listDurableAgentRuns: vi.fn(),
  getDurableRunTimeline: vi.fn(),
  listDurableAttention: vi.fn(),
  readChatRunActiveError: vi.fn(),
}));

vi.mock("@/services/durable-agent", () => ({
  listDurableOperations: mocks.listDurableOperations,
  listDurableCommands: mocks.listDurableCommands,
  getDurableOperation: mocks.getDurableOperation,
  getDurableCommand: mocks.getDurableCommand,
  listDurableAgentRuns: mocks.listDurableAgentRuns,
  getDurableRunTimeline: mocks.getDurableRunTimeline,
  listDurableAttention: mocks.listDurableAttention,
  readChatRunActiveError: mocks.readChatRunActiveError,
}));

vi.mock("@/services/tauri", () => ({
  isDesktopRuntime: () => true,
}));

function makeOperation(
  overrides: Partial<DurableOperationSummary> = {},
): DurableOperationSummary {
  return {
    id: "op-1",
    runId: "run-1",
    modelRequestId: "attempt-1",
    checkpointSeq: 1,
    modelTurnIndex: 1,
    originKind: "native_tool_call",
    toolCallId: "call-1",
    actionIndex: 0,
    toolName: "edit_file",
    changeKind: "modify",
    relativePath: "src/a.ts",
    decisionState: "approved",
    executionState: "running",
    claimedAt: 1,
    startedAt: 2,
    finishedAt: null,
    errorCode: null,
    errorMessage: null,
    runVersion: 4,
    createdAt: 1,
    updatedAt: 10,
    ...overrides,
  };
}

function makeCommand(overrides: Partial<DurableCommandSummary> = {}): DurableCommandSummary {
  return {
    id: "cmd-1",
    runId: "run-1",
    modelRequestId: "attempt-1",
    checkpointSeq: 1,
    modelTurnIndex: 1,
    originKind: "native_tool_call",
    toolCallId: "call-1",
    actionIndex: 0,
    program: "pnpm",
    arguments: ["test"],
    displayCommand: "pnpm test",
    cwdRelative: "",
    reason: "Run tests",
    riskLevel: "low",
    timeoutSeconds: 30,
    decisionState: "approved",
    executionState: "running",
    executionAttemptId: "exec-1",
    claimedAt: 1,
    startedAt: 2,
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
    preExecutionFingerprint: null,
    verificationNote: null,
    verifiedAt: null,
    errorCode: null,
    errorMessage: null,
    runVersion: 4,
    createdAt: 1,
    updatedAt: 10,
    ...overrides,
  };
}

function operationDetail(summary: DurableOperationSummary): DurableOperationDetail {
  return {
    summary,
    baseHash: null,
    baseContent: null,
    proposedContent: null,
    proposedHash: null,
    patchText: null,
    result: null,
  };
}

function commandDetail(summary: DurableCommandSummary): DurableCommandDetail {
  return { summary, result: null };
}

function makeRun(overrides: Partial<DurableAgentRun> = {}): DurableAgentRun {
  return {
    id: "run-1",
    chatId: "chat-1",
    projectId: "project-1",
    goal: "Inspect the project",
    mode: "agent",
    workflowKind: "durable",
    status: "executing_model",
    provider: "openai",
    modelId: "model-1",
    modelSettings: null,
    loopLimits: null,
    promptVersion: "v1",
    toolDefsHash: null,
    contextSnapshot: null,
    workspaceFingerprint: null,
    reportedWorkspaceFingerprint: null,
    summary: null,
    error: null,
    errorCode: null,
    stepCount: 0,
    leaseOwner: null,
    leaseEpoch: 0,
    leaseExpiresAt: null,
    runVersion: 1,
    checkpointSeq: 0,
    cancelRequestedAt: null,
    plan: null,
    stepsUsed: 0,
    nonFinalFailures: 0,
    parseFailures: 0,
    planRecoveryFailures: 0,
    planRecorded: false,
    toolCallsUsed: 0,
    archived: false,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function makeAttention(
  overrides: Partial<DurableAttentionSummary> = {},
): DurableAttentionSummary {
  return {
    chatId: "chat-1",
    runId: "run-1",
    status: "awaiting_approval",
    pendingApprovals: 1,
    pendingExecutions: 0,
    unknownCount: 0,
    interrupted: false,
    updatedAt: 10,
    ...overrides,
  };
}

function makeTimeline(overrides: Partial<DurableRunTimeline> = {}): DurableRunTimeline {
  return {
    run: makeRun(),
    plan: null,
    planRevisions: [],
    checkpoints: [],
    activity: [],
    pending: {
      pendingApprovals: 0,
      pendingExecutions: 0,
      unknownCount: 0,
      interrupted: false,
    },
    limits: null,
    completion: null,
    verification: {
      status: "none",
      receipts: [],
      currentReceipt: null,
      staleReasons: [],
    },
    ...overrides,
  };
}

function makeVerificationReceipt(
  overrides: Partial<VerificationReceipt> = {},
): VerificationReceipt {
  return {
    commandId: "cmd-1",
    runId: "run-1",
    modelRequestId: "attempt-1",
    checkpointSeq: 2,
    modelTurnIndex: 1,
    toolCallId: "call-1",
    originKind: "native_tool_call",
    executionAttemptId: "exec-1",
    commandDisplay: "pnpm test",
    cwdRelative: ".",
    riskLevel: "low",
    timeoutSeconds: 120,
    kind: "test",
    kindConfidence: "high",
    executionState: "succeeded",
    exitCode: 0,
    terminationConfirmed: true,
    cancelled: false,
    timedOut: false,
    startedAt: 100,
    finishedAt: 250,
    durationMs: 150,
    stdoutChars: 120,
    stderrChars: 0,
    stdoutTruncated: false,
    stderrTruncated: false,
    stdoutHead: "Tests  5 passed (5)",
    stdoutTail: "Tests  5 passed (5)",
    stderrHead: "",
    stderrTail: "",
    omittedOutput: false,
    outputPreviewVersion: "output-preview-v1",
    parser: {
      framework: "vitest",
      passed: 5,
      failed: 0,
      ignored: 0,
      skipped: 0,
      failureNames: [],
      confidence: "high",
      parserVersion: "verification-parser-v1",
      truncatedInput: false,
    },
    fingerprintBefore: "fingerprint-before",
    fingerprintAfter: "fingerprint-after",
    fingerprintCoverage: "bounded",
    freshness: "fresh",
    staleReasons: [],
    evidenceKind: "observed_exit",
    ...overrides,
  };
}

function makeCompletionAssessment(
  overrides: Partial<CompletionAssessment> = {},
): CompletionAssessment {
  return {
    kind: "verification_confirmed",
    reportedSummary: "All checks passed.",
    executionSummary: {
      succeededOperations: 1,
      failedOperations: 0,
      rejectedOperations: 0,
      unknownOperations: 0,
      succeededCommands: 1,
      failedCommands: 0,
      rejectedCommands: 0,
      timedOutCommands: 0,
      cancelledCommands: 0,
      unknownCommands: 0,
      attestedCommands: 0,
    },
    verificationResults: [
      {
        commandId: "cmd-1",
        commandDisplay: "pnpm test",
        kind: "test",
        kindConfidence: "high",
        executionState: "succeeded",
        exitCode: 0,
        evidenceKind: "observed_exit",
        parser: makeVerificationReceipt().parser,
        freshness: "fresh",
        staleReasons: [],
        finishedAt: 250,
      },
    ],
    staleReasons: [],
    blockers: [],
    assessedAt: 300,
    runVersion: 7,
    checkpointSeq: 3,
    workspaceFingerprintAtAssessment: "fingerprint-after",
    fingerprintCoverage: "bounded",
    ...overrides,
  };
}

function createWrapper(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
}

describe("what must be settled before a task goes on", () => {
  const command = (overrides: Partial<DurableCommandSummary>) =>
    ({
      decisionState: "approved",
      executionState: "succeeded",
      acknowledgedAt: null,
      verificationState: "not_required",
      verificationOutcome: null,
      ...overrides,
    }) as DurableCommandSummary;
  const operation = (decisionState: string, executionState: string) =>
    ({ decisionState, executionState }) as DurableOperationSummary;

  it("lists files first and counts items of one kind together", () => {
    expect(
      collectResumeBlockers(
        [operation("pending", "not_started"), operation("pending", "not_started")],
        [command({ decisionState: "approved", executionState: "not_started" })],
      ),
    ).toEqual([
      { kind: "filesPending", count: 2 },
      { kind: "commandsNotRun", count: 1 },
    ]);
  });

  it("asks to see an unknown result first, then to record it, then to settle it", () => {
    const unknown = { executionState: "unknown", verificationState: "required" } as const;
    const kinds = [
      command(unknown),
      command({ ...unknown, acknowledgedAt: 1 }),
      command({ ...unknown, acknowledgedAt: 1, verificationOutcome: "partial" }),
      command({
        ...unknown,
        acknowledgedAt: 1,
        verificationState: "verified",
        verificationOutcome: "completed",
      }),
    ].map((item) => collectResumeBlockers([], [item]).map(({ kind }) => kind));

    expect(kinds).toEqual([
      ["commandsUnseen"],
      ["commandsUnrecorded"],
      ["commandsUnsettled"],
      [],
    ]);
  });

  it("has nothing left when everything was written, run or rejected", () => {
    expect(
      collectResumeBlockers(
        [operation("approved", "succeeded"), operation("rejected", "not_required")],
        [command({}), command({ executionState: "failed" })],
      ),
    ).toEqual([]);
  });
});

describe("workflow execution state helpers", () => {
  it("identifies active operation execution states only", () => {
    for (const state of ["claimed", "applying_or_starting", "running"] as const) {
      expect(isActiveOperationExecution(state)).toBe(true);
    }
    for (const state of [
      "not_started",
      "succeeded",
      "failed",
      "unknown",
      "not_required",
    ] as const) {
      expect(isActiveOperationExecution(state)).toBe(false);
    }
  });

  it("identifies active command execution states only", () => {
    for (const state of ["claimed", "starting", "running"] as const) {
      expect(isActiveCommandExecution(state)).toBe(true);
    }
    for (const state of [
      "not_started",
      "succeeded",
      "failed",
      "cancelled",
      "timed_out",
      "unknown",
      "not_required",
    ] as const) {
      expect(isActiveCommandExecution(state)).toBe(false);
    }
  });

  it("treats active rows as polling and stops when rows settle, become unknown, or are verified", () => {
    expect(hasActiveWorkflowRecords([], [])).toBe(false);
    expect(hasActiveWorkflowRecords([makeOperation({ executionState: "running" })], [])).toBe(true);
    expect(hasActiveWorkflowRecords([], [makeCommand({ executionState: "starting" })])).toBe(true);
    expect(
      hasActiveWorkflowRecords(
        [makeOperation({ executionState: "claimed" })],
        [makeCommand({ executionState: "running" })],
      ),
    ).toBe(true);
    expect(
      hasActiveWorkflowRecords(
        [
          makeOperation({ executionState: "succeeded" }),
          makeOperation({ id: "op-2", executionState: "unknown" }),
        ],
        [],
      ),
    ).toBe(false);
    expect(
      hasActiveWorkflowRecords(
        [makeOperation({ executionState: "unknown" })],
        [makeCommand({ executionState: "unknown", verificationState: "required" })],
      ),
    ).toBe(false);
    expect(
      hasActiveWorkflowRecords(
        [makeOperation({ executionState: "not_started" })],
        [
          makeCommand({
            executionState: "succeeded",
            verificationState: "verified",
            verificationOutcome: "completed",
          }),
        ],
      ),
    ).toBe(false);
    expect(
      hasActiveWorkflowRecords(
        [],
        [
          makeCommand({
            executionState: "timed_out",
            verificationState: "verified",
          }),
        ],
      ),
    ).toBe(false);
  });

  it("drops out of active polling as rows transition from running to unknown or resolved", () => {
    const runningOperation = makeOperation({ executionState: "running" });
    expect(hasActiveWorkflowRecords([runningOperation], [])).toBe(true);
    expect(
      hasActiveWorkflowRecords([{ ...runningOperation, executionState: "unknown" }], []),
    ).toBe(false);
    expect(
      hasActiveWorkflowRecords([{ ...runningOperation, executionState: "succeeded" }], []),
    ).toBe(false);

    const runningCommand = makeCommand({ executionState: "running" });
    expect(hasActiveWorkflowRecords([], [runningCommand])).toBe(true);
    expect(
      hasActiveWorkflowRecords([], [{ ...runningCommand, executionState: "unknown" }]),
    ).toBe(false);
    expect(
      hasActiveWorkflowRecords([], [{ ...runningCommand, executionState: "failed" }]),
    ).toBe(false);
    expect(
      hasActiveWorkflowRecords(
        [],
        [{ ...runningCommand, executionState: "succeeded", verificationState: "verified" }],
      ),
    ).toBe(false);
  });

  it("returns a 1s refetch interval only when the run or rows are active", () => {
    expect(workflowRefetchInterval(false, false)).toBe(false);
    expect(workflowRefetchInterval(true, false)).toBe(1_000);
    expect(workflowRefetchInterval(false, true)).toBe(1_000);
    expect(workflowRefetchInterval(true, true)).toBe(1_000);
  });

  it("identifies blocking durable run statuses only", () => {
    for (const status of [
      "created",
      "planning",
      "executing_model",
      "executing_tools",
      "awaiting_approval",
      "awaiting_operation_results",
      "resuming",
      "interrupted",
    ] as const) {
      expect(isBlockingDurableRunStatus(status)).toBe(true);
    }
    for (const status of ["completed", "failed", "cancelled"] as const) {
      expect(isBlockingDurableRunStatus(status)).toBe(false);
      expect(isTerminalDurableRunStatus(status)).toBe(true);
    }
    expect(isTerminalDurableRunStatus("interrupted")).toBe(false);
    expect(isTerminalDurableRunStatus("executing_tools")).toBe(false);
  });

  it("polls a timeline unless the run is terminal and pending work is resolved", () => {
    expect(shouldPollDurableRunTimeline(makeTimeline())).toBe(true);
    expect(
      shouldPollDurableRunTimeline(
        makeTimeline({ run: makeRun({ status: "interrupted" }), pending: { pendingApprovals: 0, pendingExecutions: 0, unknownCount: 0, interrupted: true } }),
      ),
    ).toBe(true);
    expect(
      shouldPollDurableRunTimeline(
        makeTimeline({
          run: makeRun({ status: "completed" }),
          pending: { pendingApprovals: 1, pendingExecutions: 0, unknownCount: 0, interrupted: false },
        }),
      ),
    ).toBe(true);
    expect(
      shouldPollDurableRunTimeline(
        makeTimeline({
          run: makeRun({ status: "failed" }),
          pending: { pendingApprovals: 0, pendingExecutions: 1, unknownCount: 0, interrupted: false },
        }),
      ),
    ).toBe(true);
    expect(
      shouldPollDurableRunTimeline(
        makeTimeline({
          run: makeRun({ status: "cancelled" }),
          pending: { pendingApprovals: 0, pendingExecutions: 0, unknownCount: 1, interrupted: false },
        }),
      ),
    ).toBe(true);
    expect(
      shouldPollDurableRunTimeline(
        makeTimeline({
          run: makeRun({ status: "completed" }),
          pending: { pendingApprovals: 0, pendingExecutions: 0, unknownCount: 0, interrupted: false },
        }),
      ),
    ).toBe(false);
    const receipt = makeVerificationReceipt({ freshness: "stale", staleReasons: ["workspace_changed"] });
    expect(
      shouldPollDurableRunTimeline(
        makeTimeline({
          run: makeRun({ status: "completed" }),
          verification: {
            status: "stale",
            receipts: [receipt],
            currentReceipt: receipt,
            staleReasons: ["workspace_changed"],
          },
          completion: makeCompletionAssessment({
            kind: "partially_verified",
            staleReasons: ["workspace_changed"],
          }),
        }),
      ),
    ).toBe(false);
  });
});

describe("workflow summary merging", () => {
  it("replaces a fresh operation summary in place and appends unknown ids", () => {
    const first = makeOperation({ id: "op-1", runVersion: 4, updatedAt: 10 });
    const second = makeOperation({
      id: "op-2",
      runVersion: 4,
      updatedAt: 10,
      executionState: "succeeded",
    });
    const list = [first, second];
    const fresh = makeOperation({
      id: "op-1",
      runVersion: 5,
      updatedAt: 11,
      executionState: "succeeded",
    });

    const merged = mergeOperationSummary(list, fresh);

    expect(merged.map((item) => item.id)).toEqual(["op-1", "op-2"]);
    expect(merged[0]).toBe(fresh);
    expect(merged[1]).toBe(second);
    expect(merged).not.toBe(list);
    expect(list).toEqual([first, second]);
    expect(first.executionState).toBe("running");

    const appended = makeOperation({ id: "op-3", runVersion: 1, updatedAt: 1 });
    expect(mergeOperationSummary(list, appended).map((item) => item.id)).toEqual([
      "op-1",
      "op-2",
      "op-3",
    ]);
    expect(list).toHaveLength(2);
  });

  it("treats equal runVersion with newer or equal updatedAt as fresh", () => {
    const existing = makeOperation({ id: "op-1", runVersion: 4, updatedAt: 10 });
    const newerTimestamp = makeOperation({
      id: "op-1",
      runVersion: 4,
      updatedAt: 11,
      executionState: "succeeded",
    });
    const equalTimestamp = makeOperation({
      id: "op-1",
      runVersion: 4,
      updatedAt: 11,
      executionState: "failed",
    });

    const firstMerge = mergeOperationSummary([existing], newerTimestamp);
    expect(firstMerge).toEqual([newerTimestamp]);
    const secondMerge = mergeOperationSummary(firstMerge, equalTimestamp);
    expect(secondMerge).toEqual([equalTimestamp]);
  });

  it("ignores stale operation detail so newer list rows win", () => {
    const existing = makeOperation({
      id: "op-1",
      runVersion: 5,
      updatedAt: 20,
      executionState: "succeeded",
    });
    const staleLowerVersion = makeOperation({
      id: "op-1",
      runVersion: 4,
      updatedAt: 99,
      executionState: "running",
    });
    const staleTimestamp = makeOperation({
      id: "op-1",
      runVersion: 5,
      updatedAt: 19,
      executionState: "running",
    });
    const list = [makeOperation({ id: "op-0" }), existing, makeOperation({ id: "op-2" })];

    expect(mergeOperationSummary(list, staleLowerVersion)).toBe(list);
    expect(mergeOperationSummary(list, staleTimestamp)).toBe(list);
    expect(list[1]).toBe(existing);
    expect(list[1].runVersion).toBe(5);
    expect(list[1].updatedAt).toBe(20);
  });

  it("merges fresh command detail and ignores stale command summaries", () => {
    const existing = makeCommand({
      id: "cmd-1",
      runVersion: 5,
      updatedAt: 20,
      executionState: "succeeded",
    });
    const stale = makeCommand({
      id: "cmd-1",
      runVersion: 4,
      updatedAt: 30,
      executionState: "running",
    });
    const fresh = makeCommand({
      id: "cmd-1",
      runVersion: 6,
      updatedAt: 15,
      executionState: "running",
    });
    const list = [makeCommand({ id: "cmd-0" }), existing];

    expect(mergeCommandSummary(list, stale)).toBe(list);
    expect(list[1]).toBe(existing);

    const merged = mergeCommandSummary(list, fresh);
    expect(merged.map((item) => item.id)).toEqual(["cmd-0", "cmd-1"]);
    expect(merged[1]).toBe(fresh);
    expect(list[1]).toBe(existing);

    const appended = makeCommand({ id: "cmd-2", runVersion: 1, updatedAt: 1 });
    expect(mergeCommandSummary(list, appended).map((item) => item.id)).toEqual([
      "cmd-0",
      "cmd-1",
      "cmd-2",
    ]);
  });

  it("merges durable run summaries by id and version safely", () => {
    const existing = makeRun({ id: "run-1", runVersion: 5, updatedAt: 20, status: "executing_model" });
    const other = makeRun({ id: "run-2", runVersion: 1, updatedAt: 1 });
    const list = [other, existing];

    const staleLowerVersion = makeRun({
      id: "run-1",
      runVersion: 4,
      updatedAt: 99,
      status: "completed",
    });
    const staleTimestamp = makeRun({
      id: "run-1",
      runVersion: 5,
      updatedAt: 19,
      status: "completed",
    });
    expect(mergeDurableRunSummary(list, staleLowerVersion)).toBe(list);
    expect(mergeDurableRunSummary(list, staleTimestamp)).toBe(list);

    const equalVersionNewer = makeRun({
      id: "run-1",
      runVersion: 5,
      updatedAt: 21,
      status: "awaiting_approval",
    });
    const merged = mergeDurableRunSummary(list, equalVersionNewer);
    expect(merged.map((run) => run.id)).toEqual(["run-2", "run-1"]);
    expect(merged[1]).toBe(equalVersionNewer);
    expect(list[1]).toBe(existing);

    const newerVersion = makeRun({
      id: "run-1",
      runVersion: 6,
      updatedAt: 5,
      status: "completed",
    });
    expect(mergeDurableRunSummary(merged, newerVersion)).toEqual([other, newerVersion]);

    const appended = makeRun({ id: "run-3", runVersion: 1, updatedAt: 1 });
    expect(mergeDurableRunSummary(list, appended).map((run) => run.id)).toEqual([
      "run-2",
      "run-1",
      "run-3",
    ]);
  });
});

describe("use-durable-workflow polling and detail merge", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps polling a terminal run while list rows are active and stops once they settle", async () => {
    vi.useFakeTimers();
    const activeOperation = makeOperation({ id: "op-1", executionState: "running" });
    const settledOperation = makeOperation({
      id: "op-1",
      executionState: "unknown",
      updatedAt: 20,
    });
    mocks.listDurableOperations
      .mockResolvedValueOnce([activeOperation])
      .mockResolvedValueOnce([activeOperation])
      .mockResolvedValueOnce([settledOperation]);
    mocks.listDurableCommands.mockResolvedValue([]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableRunWorkflow("run-1", false), { wrapper });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mocks.listDurableOperations).toHaveBeenCalledTimes(1);
    expect(mocks.listDurableCommands).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(durableWorkflowKeys.operations("run-1"))).toEqual([
      activeOperation,
    ]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(mocks.listDurableOperations).toHaveBeenCalledTimes(2);
    expect(mocks.listDurableCommands).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(mocks.listDurableOperations).toHaveBeenCalledTimes(3);
    expect(queryClient.getQueryData(durableWorkflowKeys.operations("run-1"))).toEqual([
      settledOperation,
    ]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(mocks.listDurableOperations).toHaveBeenCalledTimes(3);
    expect(mocks.listDurableCommands).toHaveBeenCalledTimes(1);

    unmount();
    queryClient.clear();
  });

  it("keeps polling commands on a terminal run when only commands are active", async () => {
    vi.useFakeTimers();
    const activeCommand = makeCommand({ id: "cmd-1", executionState: "starting" });
    const settledCommand = makeCommand({
      id: "cmd-1",
      executionState: "succeeded",
      updatedAt: 30,
    });
    mocks.listDurableOperations.mockResolvedValue([]);
    mocks.listDurableCommands
      .mockResolvedValueOnce([activeCommand])
      .mockResolvedValueOnce([settledCommand]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableRunWorkflow("run-1", false), { wrapper });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mocks.listDurableOperations).toHaveBeenCalledTimes(1);
    expect(mocks.listDurableCommands).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(mocks.listDurableOperations).toHaveBeenCalledTimes(1);
    expect(mocks.listDurableCommands).toHaveBeenCalledTimes(2);
    expect(queryClient.getQueryData(durableWorkflowKeys.commands("run-1"))).toEqual([
      settledCommand,
    ]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(mocks.listDurableOperations).toHaveBeenCalledTimes(1);
    expect(mocks.listDurableCommands).toHaveBeenCalledTimes(2);

    unmount();
    queryClient.clear();
  });

  it("polls active operation detail until its execution settles", async () => {
    vi.useFakeTimers();
    mocks.getDurableOperation
      .mockResolvedValueOnce(operationDetail(makeOperation({ executionState: "running" })))
      .mockResolvedValueOnce(
        operationDetail(makeOperation({ executionState: "succeeded", updatedAt: 20 })),
      );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableOperationDetail("op-1"), { wrapper });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mocks.getDurableOperation).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(mocks.getDurableOperation).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(mocks.getDurableOperation).toHaveBeenCalledTimes(2);

    unmount();
    queryClient.clear();
  });

  it("merges operation detail into the cached list without overwriting newer rows", async () => {
    const newerListed = makeOperation({
      id: "op-1",
      runVersion: 5,
      updatedAt: 200,
      executionState: "succeeded",
    });
    const staleDetail = operationDetail(
      makeOperation({
        id: "op-1",
        runVersion: 4,
        updatedAt: 300,
        executionState: "failed",
      }),
    );
    const freshSummary = makeOperation({
      id: "op-1",
      runVersion: 6,
      updatedAt: 150,
      executionState: "succeeded",
    });
    const freshDetail = operationDetail(freshSummary);
    mocks.getDurableOperation
      .mockResolvedValueOnce(staleDetail)
      .mockResolvedValueOnce(freshDetail);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    queryClient.setQueryData(durableWorkflowKeys.operations("run-1"), [newerListed]);
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableOperationDetail("op-1"), { wrapper });

    await waitFor(() =>
      expect(queryClient.getQueryData(durableWorkflowKeys.operation("op-1"))).toEqual(staleDetail),
    );
    expect(queryClient.getQueryData(durableWorkflowKeys.operations("run-1"))).toEqual([
      newerListed,
    ]);

    await act(async () => {
      await queryClient.refetchQueries({ queryKey: durableWorkflowKeys.operation("op-1") });
    });
    await waitFor(() =>
      expect(queryClient.getQueryData(durableWorkflowKeys.operations("run-1"))).toEqual([
        freshSummary,
      ]),
    );
    expect(mocks.getDurableOperation).toHaveBeenCalledTimes(2);

    unmount();
    queryClient.clear();
  });

  it("seeds and merges command detail into the cached list", async () => {
    const firstSummary = makeCommand({
      id: "cmd-1",
      runVersion: 2,
      updatedAt: 10,
      executionState: "succeeded",
    });
    const secondSummary = makeCommand({
      id: "cmd-1",
      runVersion: 3,
      updatedAt: 20,
      executionState: "succeeded",
    });
    mocks.getDurableCommand
      .mockResolvedValueOnce(commandDetail(firstSummary))
      .mockResolvedValueOnce(commandDetail(secondSummary));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableCommandDetail("cmd-1"), { wrapper });

    await waitFor(() =>
      expect(queryClient.getQueryData(durableWorkflowKeys.commands("run-1"))).toEqual([
        firstSummary,
      ]),
    );

    await act(async () => {
      await queryClient.refetchQueries({ queryKey: durableWorkflowKeys.command("cmd-1") });
    });
    await waitFor(() =>
      expect(queryClient.getQueryData(durableWorkflowKeys.commands("run-1"))).toEqual([
        secondSummary,
      ]),
    );
    expect(mocks.getDurableCommand).toHaveBeenCalledTimes(2);

    unmount();
    queryClient.clear();
  });
});

describe("durable attention, timeline, and active run hooks", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function flushQueries() {
    for (let index = 0; index < 4; index += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
    }
  }

  it("polls durable attention while items exist and stops once resolved", async () => {
    vi.useFakeTimers();
    const attention = makeAttention();
    mocks.listDurableAttention
      .mockResolvedValueOnce([attention])
      .mockResolvedValueOnce([])
      .mockResolvedValue([attention]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableAttention("project-1"), { wrapper });

    await flushQueries();
    expect(mocks.listDurableAttention).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(durableWorkflowKeys.attention("project-1"))).toEqual([
      attention,
    ]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_500);
    });
    expect(mocks.listDurableAttention).toHaveBeenCalledTimes(2);
    expect(queryClient.getQueryData(durableWorkflowKeys.attention("project-1"))).toEqual([]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(mocks.listDurableAttention).toHaveBeenCalledTimes(2);

    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: durableWorkflowKeys.attention("project-1"),
      });
    });
    expect(mocks.listDurableAttention).toHaveBeenCalledTimes(3);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_500);
    });
    expect(mocks.listDurableAttention).toHaveBeenCalledTimes(4);

    unmount();
    queryClient.clear();
  });

  it("polls a durable run timeline until the run is terminal and resolved, merging runs", async () => {
    vi.useFakeTimers();
    const activeRun = makeRun({
      status: "executing_tools",
      runVersion: 1,
      updatedAt: 10,
    });
    const completedRun = makeRun({
      status: "completed",
      runVersion: 2,
      updatedAt: 20,
    });
    mocks.getDurableRunTimeline
      .mockResolvedValueOnce(makeTimeline({ run: activeRun }))
      .mockResolvedValueOnce(makeTimeline({ run: completedRun }));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableRunTimeline("run-1"), { wrapper });

    await flushQueries();
    expect(mocks.getDurableRunTimeline).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(durableWorkflowKeys.runs("chat-1"))).toEqual([activeRun]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    await flushQueries();
    expect(mocks.getDurableRunTimeline).toHaveBeenCalledTimes(2);
    expect(queryClient.getQueryData(durableWorkflowKeys.runs("chat-1"))).toEqual([
      completedRun,
    ]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(mocks.getDurableRunTimeline).toHaveBeenCalledTimes(2);

    unmount();
    queryClient.clear();
  });

  it("keeps polling a terminal timeline while pending work remains", async () => {
    vi.useFakeTimers();
    mocks.getDurableRunTimeline
      .mockResolvedValueOnce(
        makeTimeline({
          run: makeRun({ status: "completed" }),
          pending: {
            pendingApprovals: 0,
            pendingExecutions: 0,
            unknownCount: 1,
            interrupted: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        makeTimeline({
          run: makeRun({ status: "completed", runVersion: 2, updatedAt: 20 }),
        }),
      );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableRunTimeline("run-1"), { wrapper });

    await flushQueries();
    expect(mocks.getDurableRunTimeline).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(mocks.getDurableRunTimeline).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(mocks.getDurableRunTimeline).toHaveBeenCalledTimes(2);

    unmount();
    queryClient.clear();
  });

  it("retains completion and verification summaries and refetches them when invalidated", async () => {
    vi.useFakeTimers();
    const completedRun = makeRun({
      status: "completed",
      runVersion: 7,
      updatedAt: 300,
    });
    const receipt = makeVerificationReceipt();
    const timeline = makeTimeline({
      run: completedRun,
      verification: {
        status: "passed",
        receipts: [receipt],
        currentReceipt: receipt,
        staleReasons: [],
      },
      completion: makeCompletionAssessment(),
    });
    const refreshedTimeline = makeTimeline({
      run: { ...completedRun, runVersion: 8, updatedAt: 400 },
      verification: {
        status: "stale",
        receipts: [makeVerificationReceipt({ freshness: "stale", staleReasons: ["workspace_changed"] })],
        currentReceipt: makeVerificationReceipt({ freshness: "stale", staleReasons: ["workspace_changed"] }),
        staleReasons: ["workspace_changed"],
      },
      completion: makeCompletionAssessment({
        kind: "partially_verified",
        runVersion: 8,
        staleReasons: ["workspace_changed"],
      }),
    });
    mocks.getDurableRunTimeline
      .mockResolvedValueOnce(timeline)
      .mockResolvedValueOnce(refreshedTimeline);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableRunTimeline("run-1"), { wrapper });

    await flushQueries();
    expect(mocks.getDurableRunTimeline).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(durableWorkflowKeys.timeline("run-1"))).toEqual(timeline);
    expect(queryClient.getQueryData(durableWorkflowKeys.runs("chat-1"))).toEqual([completedRun]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(mocks.getDurableRunTimeline).toHaveBeenCalledTimes(1);

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: durableWorkflowKeys.timeline("run-1") });
    });
    expect(mocks.getDurableRunTimeline).toHaveBeenCalledTimes(2);
    expect(queryClient.getQueryData(durableWorkflowKeys.timeline("run-1"))).toEqual(
      refreshedTimeline,
    );

    unmount();
    queryClient.clear();
  });

  it("ignores stale timeline run summaries when merging into the runs cache", async () => {
    vi.useFakeTimers();
    const existing = makeRun({
      id: "run-1",
      runVersion: 5,
      updatedAt: 500,
      status: "completed",
    });
    const staleRun = makeRun({
      id: "run-1",
      runVersion: 4,
      updatedAt: 900,
      status: "executing_tools",
    });
    mocks.getDurableRunTimeline.mockResolvedValue(makeTimeline({ run: staleRun }));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    queryClient.setQueryData(durableWorkflowKeys.runs("chat-1"), [existing]);
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableRunTimeline("run-1"), { wrapper });

    await flushQueries();
    expect(queryClient.getQueryData(durableWorkflowKeys.timeline("run-1"))).toEqual(
      makeTimeline({ run: staleRun }),
    );
    expect(queryClient.getQueryData(durableWorkflowKeys.runs("chat-1"))).toEqual([existing]);

    unmount();
    queryClient.clear();
  });

  it("polls durable runs while a run blocks admission and stops once terminal", async () => {
    vi.useFakeTimers();
    const activeRun = makeRun({ status: "planning" });
    const completedRun = makeRun({ status: "completed", runVersion: 2, updatedAt: 20 });
    mocks.listDurableAgentRuns
      .mockResolvedValueOnce([activeRun])
      .mockResolvedValueOnce([completedRun]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { unmount } = renderHook(() => useDurableRuns("chat-1"), { wrapper });

    await flushQueries();
    expect(mocks.listDurableAgentRuns).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(durableWorkflowKeys.runs("chat-1"))).toEqual([activeRun]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_500);
    });
    expect(mocks.listDurableAgentRuns).toHaveBeenCalledTimes(2);
    expect(queryClient.getQueryData(durableWorkflowKeys.runs("chat-1"))).toEqual([
      completedRun,
    ]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_500);
    });
    expect(mocks.listDurableAgentRuns).toHaveBeenCalledTimes(2);

    unmount();
    queryClient.clear();
  });

  it("combines the active run, timeline, and attention counts for a chat", async () => {
    vi.useFakeTimers();
    const activeRun = makeRun({
      id: "run-1",
      status: "awaiting_approval",
      runVersion: 3,
    });
    const attention = makeAttention({
      runId: "run-1",
      status: "awaiting_approval",
      pendingApprovals: 2,
      pendingExecutions: 1,
      unknownCount: 3,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([activeRun]);
    mocks.listDurableAttention.mockResolvedValue([attention]);
    mocks.getDurableRunTimeline.mockResolvedValue(
      makeTimeline({
        run: activeRun,
        pending: {
          pendingApprovals: 2,
          pendingExecutions: 1,
          unknownCount: 3,
          interrupted: false,
        },
      }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { result, unmount } = renderHook(
      () => useActiveDurableRun("chat-1", "project-1"),
      { wrapper },
    );

    await flushQueries();
    expect(result.current.activeRun).toEqual(activeRun);
    expect(result.current.blocking).toBe(true);
    expect(result.current.timeline?.run.id).toBe("run-1");
    expect(result.current.attention).toEqual([attention]);
    expect(result.current.pendingApprovals).toBe(2);
    expect(result.current.pendingExecutions).toBe(1);
    expect(result.current.unknownCount).toBe(3);
    expect(result.current.interrupted).toBe(false);
    expect(result.current.isLoading).toBe(false);

    unmount();
    queryClient.clear();
  });

  it("treats a terminal run with matching attention as blocking", async () => {
    vi.useFakeTimers();
    const completedRun = makeRun({
      id: "run-2",
      status: "completed",
      runVersion: 4,
      createdAt: 5,
      updatedAt: 10,
    });
    const attention = makeAttention({
      runId: "run-2",
      status: "completed",
      pendingApprovals: 0,
      pendingExecutions: 1,
      unknownCount: 0,
      interrupted: true,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([completedRun]);
    mocks.listDurableAttention.mockResolvedValue([attention]);
    mocks.getDurableRunTimeline.mockResolvedValue(
      makeTimeline({
        run: completedRun,
        pending: {
          pendingApprovals: 0,
          pendingExecutions: 1,
          unknownCount: 0,
          interrupted: true,
        },
      }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { result, unmount } = renderHook(
      () => useActiveDurableRun("chat-1", "project-1"),
      { wrapper },
    );

    await flushQueries();
    expect(result.current.activeRun).toEqual(completedRun);
    expect(result.current.blocking).toBe(true);
    expect(result.current.pendingExecutions).toBe(1);
    expect(result.current.interrupted).toBe(true);

    unmount();
    queryClient.clear();
  });

  it("lets the conversation go on after a finished run that no check confirms", async () => {
    vi.useFakeTimers();
    const completedRun = makeRun({ status: "completed" });
    mocks.listDurableAgentRuns.mockResolvedValue([completedRun]);
    mocks.listDurableAttention.mockResolvedValue([
      makeAttention({
        runId: completedRun.id,
        status: "completed",
        pendingApprovals: 0,
        pendingExecutions: 0,
        unknownCount: 0,
        interrupted: false,
      }),
    ]);
    mocks.getDurableRunTimeline.mockResolvedValue(makeTimeline({ run: completedRun }));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });

    const { result, unmount } = renderHook(() => useActiveDurableRun("chat-1", "project-1"), {
      wrapper: createWrapper(queryClient),
    });

    await flushQueries();
    expect(result.current.blocking).toBe(false);
    expect(result.current.latestRun).toEqual(completedRun);

    const checks = mocks.listDurableAttention.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(mocks.listDurableAttention).toHaveBeenCalledTimes(checks);

    unmount();
    queryClient.clear();
  });

  it("ignores attention from other chats and loads the latest terminal run timeline for Chat feedback", async () => {
    vi.useFakeTimers();
    const completedRun = makeRun({ id: "run-1", status: "completed" });
    mocks.listDurableAgentRuns.mockResolvedValue([completedRun]);
    mocks.listDurableAttention.mockResolvedValue([
      makeAttention({ chatId: "chat-2", runId: "run-other" }),
    ]);
    mocks.getDurableRunTimeline.mockResolvedValue(
      makeTimeline({ run: completedRun }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { result, unmount } = renderHook(
      () => useActiveDurableRun("chat-1", "project-1"),
      { wrapper },
    );

    await flushQueries();
    expect(result.current.activeRun).toBeNull();
    expect(result.current.latestRun).toEqual(completedRun);
    expect(result.current.blocking).toBe(false);
    expect(result.current.timeline?.run).toEqual(completedRun);
    expect(result.current.attention).toHaveLength(1);
    expect(result.current.pendingApprovals).toBe(0);
    expect(result.current.pendingExecutions).toBe(0);
    expect(result.current.unknownCount).toBe(0);
    expect(result.current.interrupted).toBe(false);
    expect(mocks.getDurableRunTimeline).toHaveBeenCalledWith("run-1");

    unmount();
    queryClient.clear();
  });

  it("refreshes runs, attention, and the active timeline", async () => {
    vi.useFakeTimers();
    const activeRun = makeRun({ id: "run-1", status: "awaiting_approval" });
    mocks.listDurableAgentRuns.mockResolvedValue([activeRun]);
    mocks.listDurableAttention.mockResolvedValue([]);
    mocks.getDurableRunTimeline.mockResolvedValue(makeTimeline({ run: activeRun }));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const wrapper = createWrapper(queryClient);

    const { result, unmount } = renderHook(
      () => useActiveDurableRun("chat-1", "project-1"),
      { wrapper },
    );

    await flushQueries();
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    await act(async () => {
      await result.current.refresh();
    });

    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.runs("chat-1") });
    expect(spy).toHaveBeenCalledWith({
      queryKey: durableWorkflowKeys.attention("project-1"),
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.timeline("run-1") });

    unmount();
    queryClient.clear();
  });
});

describe("durable workflow invalidation and cache helpers", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
  });

  it("invalidates attention, runs, timeline, and operation targets", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    await invalidateDurableWorkflow(queryClient, {
      projectId: "project-1",
      chatId: "chat-1",
      runId: "run-1",
    });

    expect(spy).toHaveBeenCalledWith({
      queryKey: durableWorkflowKeys.attention("project-1"),
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.runs("chat-1") });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.timeline("run-1") });
    expect(spy).toHaveBeenCalledWith({
      queryKey: durableWorkflowKeys.operations("run-1"),
    });
    expect(spy).toHaveBeenCalledWith({
      queryKey: durableWorkflowKeys.commands("run-1"),
    });

    spy.mockClear();
    await invalidateDurableWorkflow(queryClient);
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.all });

    queryClient.clear();
  });

  it("invalidates the timeline, lists, and detail after command or operation actions", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    await invalidateDurableWorkflow(queryClient, {
      chatId: "chat-1",
      runId: "run-1",
      commandId: "cmd-1",
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.runs("chat-1") });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.timeline("run-1") });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.commands("run-1") });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.command("cmd-1") });

    spy.mockClear();
    await invalidateDurableWorkflow(queryClient, {
      runId: "run-1",
      operationId: "op-1",
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.timeline("run-1") });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.operations("run-1") });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.operation("op-1") });

    queryClient.clear();
  });

  it("merges run snapshots into the runs cache and invalidates related queries", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const existing = makeRun({ id: "run-1", runVersion: 5, updatedAt: 20 });
    const fresh = makeRun({
      id: "run-1",
      runVersion: 6,
      updatedAt: 10,
      status: "completed",
    });
    queryClient.setQueryData(durableWorkflowKeys.runs("chat-1"), [existing]);
    const spy = vi.spyOn(queryClient, "invalidateQueries");

    await mergeDurableRunIntoCache(queryClient, fresh);

    expect(queryClient.getQueryData(durableWorkflowKeys.runs("chat-1"))).toEqual([fresh]);
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.timeline("run-1") });
    expect(spy).toHaveBeenCalledWith({
      queryKey: durableWorkflowKeys.attention("project-1"),
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: durableWorkflowKeys.runs("chat-1") });

    spy.mockClear();
    const stale = makeRun({
      id: "run-1",
      runVersion: 4,
      updatedAt: 900,
      status: "failed",
    });
    await mergeDurableRunIntoCache(queryClient, stale);
    expect(queryClient.getQueryData(durableWorkflowKeys.runs("chat-1"))).toEqual([fresh]);

    queryClient.clear();
  });
});
