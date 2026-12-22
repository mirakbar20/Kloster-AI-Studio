import { renderWithProviders } from "@/test/utils";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DurableWorkflowPanel } from "@/components/durable/durable-workflow-panel";
import type { DurableAgentRunnerResult } from "@/services/durable-runner";
import type {
  CompletionAssessment,
  DurableAgentRun,
  DurableCommandDetail,
  DurableCommandSummary,
  DurableCommandVerificationOutcome,
  DurableOperationDetail,
  DurableOperationSummary,
  DurableRunTimeline,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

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

const mocks = vi.hoisted(() => ({
  listDurableAgentRuns: vi.fn(),
  listDurableOperations: vi.fn(),
  listDurableCommands: vi.fn(),
  getDurableOperation: vi.fn(),
  getDurableCommand: vi.fn(),
  approveDurableOperation: vi.fn(),
  rejectDurableOperation: vi.fn(),
  cancelDurableOperation: vi.fn(),
  executeDurableOperation: vi.fn(),
  reconcileUnknownFileOperation: vi.fn(),
  approveDurableCommand: vi.fn(),
  rejectDurableCommand: vi.fn(),
  cancelDurableCommand: vi.fn(),
  executeDurableCommand: vi.fn(),
  acknowledgeDurableCommandUnknown: vi.fn(),
  verifyDurableCommandUnknown: vi.fn(),
  cancelAgentRun: vi.fn(),
  recoverAgentRun: vi.fn(),
  resumeDurableProjectAgent: vi.fn(),
  useDurableRunTimeline: vi.fn(),
}));

vi.mock("@/services/durable-agent", () => ({
  listDurableAgentRuns: mocks.listDurableAgentRuns,
  listDurableOperations: mocks.listDurableOperations,
  listDurableCommands: mocks.listDurableCommands,
  getDurableOperation: mocks.getDurableOperation,
  getDurableCommand: mocks.getDurableCommand,
  approveDurableOperation: mocks.approveDurableOperation,
  rejectDurableOperation: mocks.rejectDurableOperation,
  cancelDurableOperation: mocks.cancelDurableOperation,
  executeDurableOperation: mocks.executeDurableOperation,
  reconcileUnknownFileOperation: mocks.reconcileUnknownFileOperation,
  approveDurableCommand: mocks.approveDurableCommand,
  rejectDurableCommand: mocks.rejectDurableCommand,
  cancelDurableCommand: mocks.cancelDurableCommand,
  executeDurableCommand: mocks.executeDurableCommand,
  acknowledgeDurableCommandUnknown: mocks.acknowledgeDurableCommandUnknown,
  verifyDurableCommandUnknown: mocks.verifyDurableCommandUnknown,
  cancelAgentRun: mocks.cancelAgentRun,
  recoverAgentRun: mocks.recoverAgentRun,
}));

vi.mock("@/services/durable-runner", () => ({
  resumeDurableProjectAgent: mocks.resumeDurableProjectAgent,
}));

vi.mock("@/hooks/use-durable-run-timeline", () => ({
  useDurableRunTimeline: mocks.useDurableRunTimeline,
}));

vi.mock("@/services/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/tauri")>();

  return {
    ...actual,
    isDesktopRuntime: () => true,
  };
});

function makeRun(overrides: Partial<DurableAgentRun> = {}): DurableAgentRun {
  return {
    id: "run-1",
    chatId: "chat-1",
    projectId: "project-1",
    goal: "Apply the requested change",
    mode: "agent",
    workflowKind: "durable",
    status: "awaiting_approval",
    provider: "openai-compatible",
    modelId: "test-model",
    modelSettings: null,
    loopLimits: null,
    promptVersion: null,
    toolDefsHash: null,
    contextSnapshot: null,
    workspaceFingerprint: null,
    reportedWorkspaceFingerprint: null,
    summary: null,
    error: null,
    errorCode: null,
    stepCount: 1,
    leaseOwner: null,
    leaseEpoch: 0,
    leaseExpiresAt: null,
    runVersion: 7,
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
    createdAt: 100,
    updatedAt: 100,
    ...overrides,
  };
}

function makeOperation(overrides: Partial<DurableOperationSummary> = {}): DurableOperationSummary {
  return {
    id: "op-1",
    runId: "run-1",
    modelRequestId: "req-1",
    checkpointSeq: 1,
    modelTurnIndex: 0,
    originKind: "native_tool_call",
    toolCallId: "call-1",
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
    createdAt: 100,
    updatedAt: 100,
    ...overrides,
  };
}

function makeOperationDetail(
  operation: DurableOperationSummary,
  overrides: Partial<DurableOperationDetail> = {},
): DurableOperationDetail {
  return {
    summary: operation,
    baseHash: "base-hash",
    baseContent: "const a = 1;\n",
    proposedContent: "const a = 2;\n",
    proposedHash: "proposed-hash",
    patchText: null,
    result: null,
    ...overrides,
  };
}

function quoteTestCommandArgument(argument: string): string {
  if (argument.length === 0) {
    return '""';
  }

  if (!/[\s"]/.test(argument)) {
    return argument;
  }

  const escaped = argument.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1");
  return `"${escaped}"`;
}

function makeCommand(overrides: Partial<DurableCommandSummary> = {}): DurableCommandSummary {
  const program = overrides.program ?? "pnpm";
  const args = overrides.arguments ?? ["test", "--filter", "my app"];

  return {
    id: "cmd-1",
    runId: "run-1",
    modelRequestId: "req-1",
    checkpointSeq: 1,
    modelTurnIndex: 0,
    originKind: "native_tool_call",
    toolCallId: "call-1",
    actionIndex: 0,
    program,
    arguments: args,
    displayCommand: [program, ...args].map(quoteTestCommandArgument).join(" "),
    cwdRelative: ".",
    reason: "Run tests",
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
    preExecutionFingerprint: null,
    verificationNote: null,
    verifiedAt: null,
    errorCode: null,
    errorMessage: null,
    runVersion: 7,
    createdAt: 100,
    updatedAt: 100,
    ...overrides,
  };
}

function makeCommandDetail(
  command: DurableCommandSummary,
  overrides: Partial<DurableCommandDetail> = {},
): DurableCommandDetail {
  return {
    summary: command,
    result: null,
    ...overrides,
  };
}

function makeReceipt(overrides: Partial<VerificationReceipt> = {}): VerificationReceipt {
  return {
    commandId: "cmd-1",
    runId: "run-1",
    modelRequestId: "req-1",
    checkpointSeq: 1,
    modelTurnIndex: 0,
    toolCallId: "call-1",
    originKind: "native_tool_call",
    executionAttemptId: "attempt-1",
    commandDisplay: "pnpm test --filter <redacted>",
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
    finishedAt: 150,
    durationMs: 50,
    stdoutChars: 12,
    stderrChars: 0,
    stdoutTruncated: false,
    stderrTruncated: false,
    stdoutHead: "5 passed",
    stdoutTail: "",
    stderrHead: "",
    stderrTail: "",
    omittedOutput: false,
    outputPreviewVersion: "preview-v1",
    parser: null,
    fingerprintBefore: "fingerprint-before",
    fingerprintAfter: "fingerprint-after",
    fingerprintCoverage: "bounded",
    freshness: "fresh",
    staleReasons: [],
    evidenceKind: "observed_exit",
    ...overrides,
  };
}

function makeVerification(overrides: Partial<VerificationSummary> = {}): VerificationSummary {
  const receipts = overrides.receipts ?? [];
  const currentReceipt =
    overrides.currentReceipt !== undefined ? overrides.currentReceipt : (receipts[0] ?? null);

  return {
    status: "passed",
    receipts,
    currentReceipt,
    staleReasons: [],
    ...overrides,
  };
}

function makeCompletion(overrides: Partial<CompletionAssessment> = {}): CompletionAssessment {
  return {
    kind: "unverified",
    reportedSummary: "Model reports that the task is complete.",
    executionSummary: {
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
    },
    verificationResults: [],
    staleReasons: [],
    blockers: [],
    assessedAt: 1_000,
    runVersion: 7,
    checkpointSeq: 1,
    workspaceFingerprintAtAssessment: "fingerprint-at-assessment",
    fingerprintCoverage: "bounded",
    ...overrides,
  };
}

function makeTimeline(
  run: DurableAgentRun,
  overrides: Partial<DurableRunTimeline> = {},
): DurableRunTimeline {
  return {
    run,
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
    verification: { status: "none", receipts: [], currentReceipt: null, staleReasons: [] },
    ...overrides,
  };
}

function timelineQuery(
  data: DurableRunTimeline | undefined,
  overrides: Record<string, unknown> = {},
) {
  return {
    data,
    isPending: data === undefined,
    isError: false,
    error: null,
    ...overrides,
  };
}

function resetMocks() {
  mocks.listDurableAgentRuns.mockReset();
  mocks.listDurableOperations.mockReset();
  mocks.listDurableCommands.mockReset();
  mocks.getDurableOperation.mockReset();
  mocks.getDurableCommand.mockReset();
  mocks.approveDurableOperation.mockReset();
  mocks.rejectDurableOperation.mockReset();
  mocks.cancelDurableOperation.mockReset();
  mocks.executeDurableOperation.mockReset();
  mocks.reconcileUnknownFileOperation.mockReset();
  mocks.approveDurableCommand.mockReset();
  mocks.rejectDurableCommand.mockReset();
  mocks.cancelDurableCommand.mockReset();
  mocks.executeDurableCommand.mockReset();
  mocks.acknowledgeDurableCommandUnknown.mockReset();
  mocks.verifyDurableCommandUnknown.mockReset();
  mocks.cancelAgentRun.mockReset();
  mocks.recoverAgentRun.mockReset();
  mocks.resumeDurableProjectAgent.mockReset();
  mocks.useDurableRunTimeline.mockReset();
}

describe("DurableWorkflowPanel", () => {
  beforeEach(() => {
    resetMocks();
    mocks.listDurableAgentRuns.mockResolvedValue([]);
    mocks.listDurableOperations.mockResolvedValue([]);
    mocks.listDurableCommands.mockResolvedValue([]);
    mocks.useDurableRunTimeline.mockReturnValue(timelineQuery(undefined, { isPending: false }));
  });

  it("shows an empty state when a chat has no durable runs", async () => {
    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    expect(await screen.findByText("No durable agent runs")).toBeInTheDocument();
    expect(screen.getByText(/appear here with their approvals/i)).toBeInTheDocument();
  });

  it("selects the latest run by default and lets the user switch runs", async () => {
    const user = userEvent.setup();
    const older = makeRun({ id: "run-old", goal: "Older goal", createdAt: 10 });
    const latest = makeRun({ id: "run-new", goal: "Latest goal", createdAt: 20 });
    mocks.listDurableAgentRuns.mockResolvedValue([older, latest]);

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    expect(await screen.findByText("Latest goal")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Durable run"), "run-old");
    expect(await screen.findByText("Older goal")).toBeInTheDocument();
  });

  it("renders a pending command preview with the security disclosure and approves it", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_approval", runVersion: 7 });
    const command = makeCommand();
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));
    mocks.approveDurableCommand.mockResolvedValue(
      makeCommandDetail({ ...command, decisionState: "approved" }),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    expect(await screen.findByText(COMMAND_DISCLOSURE)).toBeInTheDocument();
    expect(screen.getByText("Waiting for approval")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Resume agent" })).not.toBeInTheDocument();
    expect(screen.getAllByText('pnpm test --filter "my app"').length).toBeGreaterThan(0);
    expect(screen.getByText(/cwd \. · low risk · timeout 120s/)).toBeInTheDocument();
    expect(screen.getByText("Reason: Run tests")).toBeInTheDocument();

    const region = screen.getByRole("region", { name: "Commands" });
    await user.click(within(region).getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(mocks.approveDurableCommand).toHaveBeenCalledWith("cmd-1", 7);
    });
    expect(mocks.executeDurableCommand).not.toHaveBeenCalled();
    expect(
      await screen.findByText("Approved. The command has not been executed."),
    ).toBeInTheDocument();
  });

  it("approves and executes a pending file operation with preview content", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_approval", runVersion: 4 });
    let operation = makeOperation();
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockImplementation(async () => [operation]);
    mocks.getDurableOperation.mockImplementation(async () => makeOperationDetail(operation));
    mocks.approveDurableOperation.mockImplementation(async () => {
      operation = { ...operation, decisionState: "approved" };
      return makeOperationDetail(operation);
    });
    mocks.executeDurableOperation.mockImplementation(async () => {
      operation = { ...operation, executionState: "succeeded" };
      return {
        operation: makeOperationDetail(operation),
        applied: true,
        outcome: "succeeded" as const,
        errorCode: null,
        error: null,
      };
    });

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "File operations" });
    const preview = await within(region).findByRole("group", {
      name: "Diff preview: src/main.ts",
    });
    expect(preview).toHaveTextContent("const a = 1;");
    expect(preview).toHaveTextContent("const a = 2;");
    expect(preview).toHaveTextContent("Modified file");
    expect(preview).toHaveTextContent("+1");
    expect(preview).toHaveTextContent("−1");
    expect(within(region).getByRole("button", { name: "Approve" })).toBeInTheDocument();

    await user.click(within(region).getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(mocks.approveDurableOperation).toHaveBeenCalledWith("op-1", 4);
    });

    await user.click(await within(region).findByRole("button", { name: "Execute" }));

    await waitFor(() => {
      expect(mocks.executeDurableOperation).toHaveBeenCalledWith("op-1", 4);
    });
    expect(await screen.findByText("Operation applied.")).toBeInTheDocument();
    expect(mocks.approveDurableCommand).not.toHaveBeenCalled();
  });

  it("acknowledges an unknown command outcome before recording verification", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 9 });
    let command = makeCommand({
      decisionState: "approved",
      executionState: "unknown",
      unknownReason: "Process exit was not observed",
      acknowledgedAt: null,
      verificationState: "required",
      runVersion: 9,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockImplementation(async () => [command]);
    mocks.getDurableCommand.mockImplementation(async () => makeCommandDetail(command));
    mocks.acknowledgeDurableCommandUnknown.mockImplementation(async () => {
      command = { ...command, acknowledgedAt: 500 };
      return makeCommandDetail(command);
    });
    mocks.verifyDurableCommandUnknown.mockImplementation(
      async (
        _commandId: string,
        _expectedRunVersion: number,
        outcome: DurableCommandVerificationOutcome,
        note: string | null,
      ) => {
        command = {
          ...command,
          verificationState: "verified",
          verificationOutcome: outcome,
          verificationNote: note,
          preExecutionFingerprint: "fingerprint-before",
          verificationFingerprint: "fingerprint-after",
          verifiedAt: 900,
        };
        return makeCommandDetail(command);
      },
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    expect(await screen.findByText(UNKNOWN_COMMAND_WARNING)).toBeInTheDocument();
    expect(screen.queryByLabelText("Verification outcome")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Acknowledge unknown outcome" }));

    await waitFor(() => {
      expect(mocks.acknowledgeDurableCommandUnknown).toHaveBeenCalledWith("cmd-1", 9);
    });

    const outcomeSelect = await screen.findByLabelText("Verification outcome");
    expect(screen.getByText(/not an observed exit code/)).toBeInTheDocument();
    expect(screen.getByText(/fresh workspace snapshot/)).toBeInTheDocument();

    await user.selectOptions(outcomeSelect, "completed");
    await user.type(screen.getByLabelText("Verification note"), "Ran the test suite manually");
    await user.click(screen.getByRole("button", { name: "Record verification" }));

    await waitFor(() => {
      expect(mocks.verifyDurableCommandUnknown).toHaveBeenCalledWith(
        "cmd-1",
        9,
        "completed",
        "Ran the test suite manually",
      );
    });

    expect(await screen.findByText("fingerprint-before")).toBeInTheDocument();
    expect(screen.getByText("fingerprint-after")).toBeInTheDocument();
    expect(screen.getByText("Outcome: completed")).toBeInTheDocument();
    expect(screen.getByText("Verification state: verified")).toBeInTheDocument();
    const recorded = screen.getByText("Recorded verification").closest("div");
    expect(recorded).not.toBeNull();
    expect(
      within(recorded as HTMLElement).getByText("User-attested — no observed exit code"),
    ).toBeInTheDocument();
    expect(within(recorded as HTMLElement).getByText("completed").className).not.toContain(
      "text-success",
    );
  });

  it.each(["partial", "unresolved"] as const)(
    "labels %s verification outcomes as still required instead of user-attested",
    async (outcome) => {
      const run = makeRun({ status: "awaiting_operation_results", runVersion: 9 });
      const command = makeCommand({
        decisionState: "approved",
        executionState: "unknown",
        unknownReason: "Process exit was not observed",
        acknowledgedAt: 500,
        verificationState: "required",
        verificationOutcome: outcome,
        preExecutionFingerprint: "fingerprint-before",
        verificationFingerprint: "fingerprint-after",
        verificationNote: "Only one subset may have run.",
        verifiedAt: null,
        runVersion: 9,
      });
      mocks.listDurableAgentRuns.mockResolvedValue([run]);
      mocks.listDurableCommands.mockResolvedValue([command]);
      mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

      renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

      expect(await screen.findByText("Verification still required")).toBeInTheDocument();
      const pending = screen.getByText("Verification still required").closest("div");
      expect(pending).not.toBeNull();
      expect(within(pending as HTMLElement).getByText(outcome)).toBeInTheDocument();
      expect(
        within(pending as HTMLElement).getByText("Run remains blocked"),
      ).toBeInTheDocument();
      expect(within(pending as HTMLElement).queryByText(/User-attested/)).not.toBeInTheDocument();
      expect(screen.queryByText("Recorded verification")).not.toBeInTheDocument();
      expect(screen.getByText("Verification state: required")).toBeInTheDocument();
      expect(screen.getByText("fingerprint-after")).toBeInTheDocument();
      expect(screen.getByText("Outcome: " + outcome)).toBeInTheDocument();
      expect(screen.getByLabelText("Verification outcome")).toBeInTheDocument();
    },
  );

  it("cancels an approved command with neutral confirmation despite command_cancelled metadata", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 8 });
    let command = makeCommand({
      decisionState: "approved",
      executionState: "not_started",
      runVersion: 8,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockImplementation(async () => [command]);
    mocks.getDurableCommand.mockImplementation(async () => makeCommandDetail(command));
    mocks.cancelDurableCommand.mockImplementation(async () => {
      command = {
        ...command,
        decisionState: "cancelled",
        executionState: "not_required",
        errorCode: "command_cancelled",
        errorMessage: "The proposed terminal command was cancelled by the user.",
      };
      return makeCommandDetail(command);
    });

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    const cancelButton = await within(region).findByRole("button", {
      name: "Cancel execution",
    });
    const hint = within(region).getByText(COMMAND_CANCEL_NOT_STARTED_HINT);
    expect(hint).toBeVisible();
    expect(cancelButton).toHaveAttribute("aria-describedby", hint.id);

    await user.click(cancelButton);

    await waitFor(() => {
      expect(mocks.cancelDurableCommand).toHaveBeenCalledWith("cmd-1", 8);
    });
    expect(await within(region).findByRole("status")).toHaveTextContent("Command cancelled.");
    await waitFor(() => {
      expect(
        within(region).queryByRole("button", { name: "Cancel execution" }),
      ).not.toBeInTheDocument();
    });
    expect(within(region).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(region).queryByText(/command_cancelled/)).not.toBeInTheDocument();
    expect(
      within(region).getByText("Cancelled — the command will not be executed."),
    ).toBeInTheDocument();
  });

  it("reports requested cancellation while a running command is still running", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 8 });
    let command = makeCommand({
      decisionState: "approved",
      executionState: "running",
      runVersion: 8,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockImplementation(async () => [command]);
    mocks.getDurableCommand.mockImplementation(async () => makeCommandDetail(command));
    mocks.cancelDurableCommand.mockImplementation(async () => {
      command = { ...command, cancelRequestedAt: 900 };
      return makeCommandDetail(command);
    });

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    const cancelButton = await within(region).findByRole("button", {
      name: "Cancel execution",
    });
    const hint = within(region).getByText(COMMAND_CANCEL_RUNNING_HINT);
    expect(hint).toBeVisible();
    expect(cancelButton).toHaveAttribute("aria-describedby", hint.id);

    await user.click(cancelButton);

    await waitFor(() => {
      expect(mocks.cancelDurableCommand).toHaveBeenCalledWith("cmd-1", 8);
    });
    expect(
      await within(region).findByText("Cancellation requested. The command is still running."),
    ).toHaveAttribute("role", "status");
    expect(within(region).queryByText("Command cancelled.")).not.toBeInTheDocument();
  });

  it("warns without claiming confirmation when command cancellation outcome is unknown", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 8 });
    let command = makeCommand({
      decisionState: "approved",
      executionState: "running",
      runVersion: 8,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockImplementation(async () => [command]);
    mocks.getDurableCommand.mockImplementation(async () => makeCommandDetail(command));
    mocks.cancelDurableCommand.mockImplementation(async () => {
      command = {
        ...command,
        executionState: "unknown",
        unknownReason: "Process exit was not observed",
        verificationState: "required",
        errorCode: "command_outcome_unknown",
        errorMessage: "Command outcome could not be confirmed.",
      };
      return makeCommandDetail(command);
    });

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    await user.click(
      await within(region).findByRole("button", {
        name: "Cancel execution",
      }),
    );

    await waitFor(() => {
      expect(mocks.cancelDurableCommand).toHaveBeenCalledWith("cmd-1", 8);
    });
    expect(
      await within(region).findByText(
        "Cancellation requested, but the command outcome is unknown; verify it below.",
      ),
    ).toHaveAttribute("role", "alert");
    expect(within(region).queryByText("Command cancelled.")).not.toBeInTheDocument();
    expect(await within(region).findByText(UNKNOWN_COMMAND_WARNING)).toBeInTheDocument();
  });

  it("allows cancelling approved not_started commands on terminal runs while keeping running cancellation", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "cancelled", runVersion: 10 });
    const notStarted = makeCommand({
      id: "cmd-not-started",
      program: "pnpm",
      arguments: ["test"],
      decisionState: "approved",
      executionState: "not_started",
      runVersion: 10,
    });
    const running = makeCommand({
      id: "cmd-running",
      program: "pnpm",
      arguments: ["build"],
      decisionState: "approved",
      executionState: "running",
      runVersion: 10,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([notStarted, running]);
    mocks.getDurableCommand.mockImplementation(async (commandId: string) =>
      makeCommandDetail(commandId === "cmd-running" ? running : notStarted),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    await within(region).findByRole("button", { name: /pnpm test/ });
    expect(
      within(region).getByRole("button", { name: "Cancel execution" }),
    ).toBeVisible();
    expect(within(region).getByText(COMMAND_CANCEL_NOT_STARTED_HINT)).toBeVisible();
    expect(within(region).queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: "Execute" })).not.toBeInTheDocument();

    await user.click(await within(region).findByRole("button", { name: /pnpm build/ }));

    const cancelButton = await within(region).findByRole("button", {
      name: "Cancel execution",
    });
    const hint = within(region).getByText(COMMAND_CANCEL_RUNNING_HINT);
    expect(hint).toBeVisible();
    expect(cancelButton).toHaveAttribute("aria-describedby", hint.id);
  });

  it("reconciles an unknown file operation on a terminal cancelled run", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "cancelled", runVersion: 12 });
    let operation = makeOperation({
      decisionState: "approved",
      executionState: "unknown",
      errorCode: "operation_outcome_unknown",
      errorMessage: "The target file state is unknown.",
      runVersion: 12,
    });
    let listCalls = 0;
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockImplementation(async () => {
      listCalls += 1;
      return [operation];
    });
    mocks.getDurableOperation.mockImplementation(async () => makeOperationDetail(operation));
    mocks.reconcileUnknownFileOperation.mockImplementation(async () => {
      operation = {
        ...operation,
        executionState: "succeeded",
        errorCode: null,
        errorMessage: null,
      };
      return {
        operation: makeOperationDetail(operation),
        applied: true,
        outcome: "succeeded" as const,
        errorCode: null,
        error: null,
      };
    });

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "File operations" });
    const reconcileButton = await within(region).findByRole("button", {
      name: "Reconcile unknown",
    });
    expect(within(region).queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: "Execute" })).not.toBeInTheDocument();
    expect(
      within(region).queryByRole("button", { name: "Cancel operation" }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(listCalls).toBeGreaterThanOrEqual(1));
    const callsBefore = listCalls;

    await user.click(reconcileButton);

    await waitFor(() => {
      expect(mocks.reconcileUnknownFileOperation).toHaveBeenCalledWith("op-1", 12);
    });
    expect(await within(region).findByText("Operation applied.")).toBeInTheDocument();
    await waitFor(() => expect(listCalls).toBeGreaterThan(callsBefore));
    await waitFor(() => {
      expect(
        within(region).queryByRole("button", { name: "Reconcile unknown" }),
      ).not.toBeInTheDocument();
    });
  });

  it("acknowledges and verifies an unknown command on a terminal cancelled run", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "cancelled", runVersion: 12 });
    let command = makeCommand({
      decisionState: "approved",
      executionState: "unknown",
      unknownReason: "Startup recovery could not confirm process start",
      acknowledgedAt: null,
      verificationState: "required",
      runVersion: 12,
    });
    let listCalls = 0;
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockImplementation(async () => {
      listCalls += 1;
      return [command];
    });
    mocks.getDurableCommand.mockImplementation(async () => makeCommandDetail(command));
    mocks.acknowledgeDurableCommandUnknown.mockImplementation(async () => {
      command = { ...command, acknowledgedAt: 500 };
      return makeCommandDetail(command);
    });
    mocks.verifyDurableCommandUnknown.mockImplementation(
      async (
        _commandId: string,
        _expectedRunVersion: number,
        outcome: DurableCommandVerificationOutcome,
        note: string | null,
      ) => {
        command = {
          ...command,
          verificationState: "verified",
          verificationOutcome: outcome,
          verificationNote: note,
          preExecutionFingerprint: "fingerprint-before",
          verificationFingerprint: "fingerprint-after",
          verifiedAt: 900,
        };
        return makeCommandDetail(command);
      },
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    expect(await within(region).findByText(UNKNOWN_COMMAND_WARNING)).toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: "Execute" })).not.toBeInTheDocument();
    expect(
      within(region).queryByRole("button", { name: "Cancel execution" }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(listCalls).toBeGreaterThanOrEqual(1));
    const callsBeforeAcknowledge = listCalls;

    await user.click(
      within(region).getByRole("button", { name: "Acknowledge unknown outcome" }),
    );

    await waitFor(() => {
      expect(mocks.acknowledgeDurableCommandUnknown).toHaveBeenCalledWith("cmd-1", 12);
    });
    await waitFor(() => expect(listCalls).toBeGreaterThan(callsBeforeAcknowledge));
    const outcomeSelect = await within(region).findByLabelText("Verification outcome");
    expect(within(region).getByText(/not an observed exit code/)).toBeInTheDocument();

    await user.selectOptions(outcomeSelect, "completed");
    const callsBeforeVerify = listCalls;
    await user.click(within(region).getByRole("button", { name: "Record verification" }));

    await waitFor(() => {
      expect(mocks.verifyDurableCommandUnknown).toHaveBeenCalledWith(
        "cmd-1",
        12,
        "completed",
        null,
      );
    });
    expect(await within(region).findByText("fingerprint-before")).toBeInTheDocument();
    expect(within(region).getByText("Outcome: completed")).toBeInTheDocument();
    await waitFor(() => expect(listCalls).toBeGreaterThan(callsBeforeVerify));
  });

  it("disables resume while file operations or commands remain unresolved", async () => {
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 11 });
    const operation = makeOperation({
      decisionState: "pending",
      executionState: "not_started",
      runVersion: 11,
    });
    const command = makeCommand({
      decisionState: "approved",
      executionState: "unknown",
      acknowledgedAt: null,
      verificationState: "required",
      runVersion: 11,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockResolvedValue([operation]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableOperation.mockResolvedValue(makeOperationDetail(operation));
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const resumeSection = await screen.findByRole("region", { name: "Resume" });
    expect(
      await within(resumeSection).findByText("1 file operation awaiting approval"),
    ).toBeInTheDocument();
    expect(
      within(resumeSection).getByText("1 unknown command outcome awaiting acknowledgment"),
    ).toBeInTheDocument();
    expect(
      within(resumeSection).getByText("Resolve the remaining items before resuming."),
    ).toBeInTheDocument();
    expect(within(resumeSection).getByRole("button", { name: "Resume agent" })).toBeDisabled();
    expect(screen.queryByText("Waiting for approval")).not.toBeInTheDocument();
    expect(mocks.resumeDurableProjectAgent).not.toHaveBeenCalled();
  });

  it("resumes the agent once resolved, disables during the request, and reports the result", async () => {
    const user = userEvent.setup();
    const onResumed = vi.fn();
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 11 });
    const operation = makeOperation({
      decisionState: "approved",
      executionState: "succeeded",
      runVersion: 11,
    });
    const command = makeCommand({
      decisionState: "approved",
      executionState: "succeeded",
      exitCode: 0,
      runVersion: 11,
    });
    let resolveResume: (value: DurableAgentRunnerResult) => void = () => {};
    const pendingResume = new Promise<DurableAgentRunnerResult>((resolve) => {
      resolveResume = resolve;
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockResolvedValue([operation]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableOperation.mockResolvedValue(makeOperationDetail(operation));
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));
    mocks.resumeDurableProjectAgent.mockReturnValue(pendingResume);

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" onResumed={onResumed} />);

    const resumeSection = await screen.findByRole("region", { name: "Resume" });
    expect(
      await screen.findByText("All operations and commands are resolved."),
    ).toBeInTheDocument();
    const resumeButton = within(resumeSection).getByRole("button", { name: "Resume agent" });
    await waitFor(() => expect(resumeButton).toBeEnabled());

    await user.click(resumeButton);

    await waitFor(() => {
      expect(mocks.resumeDurableProjectAgent).toHaveBeenCalledWith("run-1", 11);
    });
    const busyButton = await within(resumeSection).findByRole("button", { name: "Resuming…" });
    expect(busyButton).toBeDisabled();

    resolveResume({
      run: makeRun({ status: "completed", runVersion: 12, summary: "All done." }),
      status: "completed",
      summary: "All done.",
      error: null,
    });

    await waitFor(() => {
      expect(onResumed).toHaveBeenCalledWith(
        expect.objectContaining({ status: "completed", summary: "All done." }),
      );
    });
    expect(await screen.findByText("All done.")).toBeInTheDocument();
    expect(mocks.resumeDurableProjectAgent).toHaveBeenCalledTimes(1);
  });

  it("does not claim success when a file operation execution outcome is unknown", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 5 });
    let operation = makeOperation({
      decisionState: "approved",
      executionState: "not_started",
      runVersion: 5,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockImplementation(async () => [operation]);
    mocks.getDurableOperation.mockImplementation(async () => makeOperationDetail(operation));
    mocks.executeDurableOperation.mockImplementation(async () => {
      operation = {
        ...operation,
        executionState: "unknown",
        errorCode: "operation_outcome_unknown",
        errorMessage: "The target file matches neither the approved original nor desired state.",
      };
      return {
        operation: makeOperationDetail(operation),
        applied: false,
        outcome: "unknown" as const,
        errorCode: "operation_outcome_unknown",
        error: "The target file matches neither the approved original nor desired state.",
      };
    });

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "File operations" });
    await within(region).findByRole("group", { name: "Diff preview: src/main.ts" });
    await user.click(within(region).getByRole("button", { name: "Execute" }));

    await waitFor(() => {
      expect(mocks.executeDurableOperation).toHaveBeenCalledWith("op-1", 5);
    });

    expect(
      await screen.findByText(/The target file matches neither the approved original/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Operation applied.")).not.toBeInTheDocument();
    expect(
      await within(region).findByRole("button", { name: "Reconcile unknown" }),
    ).toBeInTheDocument();
  });

  it("cancels an approved but not executed file operation", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 5 });
    let operation = makeOperation({
      decisionState: "approved",
      executionState: "not_started",
      runVersion: 5,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockImplementation(async () => [operation]);
    mocks.getDurableOperation.mockImplementation(async () => makeOperationDetail(operation));
    mocks.cancelDurableOperation.mockImplementation(async () => {
      operation = {
        ...operation,
        decisionState: "cancelled",
        executionState: "not_required",
        errorCode: "operation_cancelled",
        errorMessage: "The proposed file operation was cancelled by the user.",
      };
      return makeOperationDetail(operation);
    });

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "File operations" });
    const cancelButton = await within(region).findByRole("button", {
      name: "Cancel operation",
    });
    await user.click(cancelButton);

    await waitFor(() => {
      expect(mocks.cancelDurableOperation).toHaveBeenCalledWith("op-1", 5);
    });
    expect(
      await within(region).findByText("Operation cancelled. The file will not be changed."),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(within(region).getByText("cancelled", { exact: true })).toBeInTheDocument();
    });
    expect(within(region).queryByRole("button", { name: "Execute" })).not.toBeInTheDocument();
    expect(mocks.executeDurableOperation).not.toHaveBeenCalled();
  });

  it("requests cancellation without optimistic status change and guards duplicate clicks", async () => {
    const user = userEvent.setup();
    let currentRun = makeRun({ status: "awaiting_approval", runVersion: 7 });
    const cancelledRun = makeRun({ status: "cancelled", runVersion: 8 });
    let resolveCancel: (value: DurableAgentRun) => void = () => {};
    const pendingCancel = new Promise<DurableAgentRun>((resolve) => {
      resolveCancel = resolve;
    });
    mocks.listDurableAgentRuns.mockImplementation(async () => [currentRun]);
    mocks.cancelAgentRun.mockReturnValue(pendingCancel);

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const controls = await screen.findByRole("region", { name: "Run controls" });
    const cancelButton = within(controls).getByRole("button", { name: "Cancel run" });
    expect(cancelButton).toBeEnabled();
    const cancelDisclosure = within(controls).getByText(CANCEL_RUN_DISCLOSURE);
    expect(cancelDisclosure).toBeVisible();
    expect(cancelButton).toHaveAttribute("aria-describedby", cancelDisclosure.id);
    expect(within(controls).queryByRole("button", { name: "Recover run" })).not.toBeInTheDocument();

    await user.click(cancelButton);

    await waitFor(() => {
      expect(mocks.cancelAgentRun).toHaveBeenCalledWith("run-1", 7);
    });
    expect(mocks.cancelAgentRun).toHaveBeenCalledTimes(1);
    expect(within(controls).getByRole("status")).toHaveTextContent("Cancellation requested…");
    expect(screen.getByText("awaiting_approval", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText("cancelled", { exact: true })).not.toBeInTheDocument();

    const busyCancel = within(controls).getByRole("button", { name: "Cancel run" });
    expect(busyCancel).toBeDisabled();
    await user.click(busyCancel).catch(() => undefined);
    expect(mocks.cancelAgentRun).toHaveBeenCalledTimes(1);

    currentRun = cancelledRun;
    resolveCancel(cancelledRun);

    await waitFor(() => {
      expect(within(controls).getByRole("status")).toHaveTextContent("Run cancelled.");
    });
    expect(screen.getByText("cancelled", { exact: true })).toBeInTheDocument();
    expect(
      within(controls).queryByRole("button", { name: "Cancel run" }),
    ).not.toBeInTheDocument();
    expect(within(controls).queryByText(CANCEL_RUN_DISCLOSURE)).not.toBeInTheDocument();
    expect(mocks.cancelAgentRun).toHaveBeenCalledTimes(1);
  });

  it("does not advertise recovery for paused runs with no recover control", async () => {
    const run = makeRun({
      status: "awaiting_approval",
      leaseOwner: "dead-owner",
      leaseExpiresAt: Date.now() - 1_000,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const controls = await screen.findByRole("region", { name: "Run controls" });
    expect(within(controls).getByRole("button", { name: "Cancel run" })).toBeEnabled();
    expect(within(controls).queryByRole("button", { name: "Recover run" })).not.toBeInTheDocument();
    expect(
      screen.queryByText("Lease expired — recovery is available."),
    ).not.toBeInTheDocument();
  });

  it("reports an honest outcome when cancellation returns an already completed run", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_approval", runVersion: 7 });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.cancelAgentRun.mockResolvedValue(makeRun({ status: "completed", runVersion: 8 }));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const controls = await screen.findByRole("region", { name: "Run controls" });
    await user.click(within(controls).getByRole("button", { name: "Cancel run" }));

    await waitFor(() => {
      expect(within(controls).getByRole("status")).toHaveTextContent(
        "Run is already completed.",
      );
    });
    expect(within(controls).queryByText("Run cancelled.")).not.toBeInTheDocument();
  });

  it("reports an unconfirmed cancellation without claiming the run was cancelled", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "executing_tools", runVersion: 7 });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.cancelAgentRun.mockResolvedValue(
      makeRun({ status: "awaiting_operation_results", runVersion: 8 }),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const controls = await screen.findByRole("region", { name: "Run controls" });
    await user.click(within(controls).getByRole("button", { name: "Cancel run" }));

    await waitFor(() => {
      expect(within(controls).getByRole("status")).toHaveTextContent(
        "Cancellation could not be confirmed — run is paused (awaiting_operation_results).",
      );
    });
    expect(within(controls).queryByText("Run cancelled.")).not.toBeInTheDocument();
  });

  it("shows an error and does not claim cancellation when the cancel request fails", async () => {
    const user = userEvent.setup();
    const run = makeRun({
      status: "executing_model",
      runVersion: 7,
      leaseExpiresAt: Date.now() + 60_000,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.cancelAgentRun.mockRejectedValue(
      new Error("The durable run changed before cancellation was requested."),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const controls = await screen.findByRole("region", { name: "Run controls" });
    await user.click(within(controls).getByRole("button", { name: "Cancel run" }));

    expect(await within(controls).findByRole("alert")).toHaveTextContent(
      "The durable run changed before cancellation was requested.",
    );
    expect(within(controls).queryByText("Run cancelled.")).not.toBeInTheDocument();
    expect(within(controls).queryByText("Cancellation requested…")).not.toBeInTheDocument();
    expect(screen.getByText("executing_model", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText("cancelled", { exact: true })).not.toBeInTheDocument();
  });

  it("recovers a stale-lease run with null token, disables while in flight, and reports the actual state", async () => {
    const user = userEvent.setup();
    let currentRun = makeRun({
      status: "executing_model",
      runVersion: 9,
      leaseOwner: "dead-owner",
      leaseExpiresAt: Date.now() - 1_000,
      error: "The model request outcome is unknown after the process stopped.",
      errorCode: "attempt_outcome_unknown",
    });
    const recoveredRun = makeRun({
      status: "interrupted",
      runVersion: 10,
      error: "The model request outcome is unknown; explicit resume is required.",
      errorCode: "attempt_outcome_unknown",
    });
    let resolveRecover: (value: DurableAgentRun) => void = () => {};
    const pendingRecover = new Promise<DurableAgentRun>((resolve) => {
      resolveRecover = resolve;
    });
    mocks.listDurableAgentRuns.mockImplementation(async () => [currentRun]);
    mocks.recoverAgentRun.mockReturnValue(pendingRecover);

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    expect(
      await screen.findByText("Lease expired — recovery is available."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "A model request outcome may be unknown; it will not be retried automatically.",
      ),
    ).toBeInTheDocument();

    const controls = await screen.findByRole("region", { name: "Run controls" });
    expect(within(controls).getByRole("button", { name: "Cancel run" })).toBeEnabled();
    const recoverButton = within(controls).getByRole("button", { name: "Recover run" });
    expect(recoverButton).toBeEnabled();

    await user.click(recoverButton);

    await waitFor(() => {
      expect(mocks.recoverAgentRun).toHaveBeenCalledWith("run-1", null);
    });
    expect(mocks.recoverAgentRun).toHaveBeenCalledTimes(1);
    expect(within(controls).getByRole("status")).toHaveTextContent("Recovery requested…");
    expect(within(controls).getByRole("button", { name: "Recover run" })).toBeDisabled();
    expect(within(controls).getByRole("button", { name: "Cancel run" })).toBeDisabled();
    expect(screen.getByText("executing_model", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText("interrupted", { exact: true })).not.toBeInTheDocument();

    await user
      .click(within(controls).getByRole("button", { name: "Recover run" }))
      .catch(() => undefined);
    expect(mocks.recoverAgentRun).toHaveBeenCalledTimes(1);

    currentRun = recoveredRun;
    resolveRecover(recoveredRun);

    await waitFor(() => {
      expect(within(controls).getByRole("status")).toHaveTextContent(
        "Run state reconciled: interrupted — explicit resume may be available.",
      );
    });
    expect(await screen.findByRole("region", { name: "Resume" })).toBeInTheDocument();
    expect(
      screen.getByText("Run interrupted - explicit resume may be available."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Lease expired — recovery is available."),
    ).not.toBeInTheDocument();
    expect(mocks.recoverAgentRun).toHaveBeenCalledTimes(1);
  });

  it("shows an error and no reconciled claim when recovery fails", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "interrupted", runVersion: 12 });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.recoverAgentRun.mockRejectedValue(new Error("The durable run could not be recovered."));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    expect(
      await screen.findByText(
        "A model request outcome may be unknown; it will not be retried automatically.",
      ),
    ).toBeInTheDocument();
    const controls = await screen.findByRole("region", { name: "Run controls" });
    await user.click(within(controls).getByRole("button", { name: "Recover run" }));

    expect(await within(controls).findByRole("alert")).toHaveTextContent(
      "The durable run could not be recovered.",
    );
    expect(within(controls).queryByText(/Run state reconciled/)).not.toBeInTheDocument();
    expect(
      within(controls).queryByText(/explicit resume may be available/),
    ).not.toBeInTheDocument();
  });

  it("shows the recorded plan as informational steps with budget metadata", async () => {
    const run = makeRun({
      planRecorded: true,
      plan: ["Inspect the target file", "Apply the requested change"],
      stepsUsed: 2,
      toolCallsUsed: 3,
      loopLimits: {
        maxSteps: 6,
        maxContextChars: 60_000,
        maxToolCalls: 20,
        toolTimeoutMs: 30_000,
        maxDuplicateToolCalls: 3,
        requirePlan: true,
      },
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const plan = await screen.findByRole("region", { name: "Recorded plan (informational)" });
    expect(within(plan).getByText("Recorded plan (informational)")).toBeInTheDocument();
    expect(within(plan).getByText("Inspect the target file")).toBeInTheDocument();
    expect(within(plan).getByText("Apply the requested change")).toBeInTheDocument();
    expect(within(plan).getByText(/not tracked as completed/)).toBeInTheDocument();
    expect(within(plan).getByText(/Budget: 2\/6 steps/)).toBeInTheDocument();
    expect(within(plan).queryByText("completed", { exact: true })).not.toBeInTheDocument();
    expect(within(plan).queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("shows pending approval counts for awaiting_approval runs", async () => {
    const run = makeRun({ status: "awaiting_approval", runVersion: 4 });
    const operation = makeOperation({ runVersion: 4 });
    const command = makeCommand({ runVersion: 4 });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockResolvedValue([operation]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableOperation.mockResolvedValue(makeOperationDetail(operation));
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const pending = await screen.findByRole("region", { name: "Pending work" });
    expect(await within(pending).findByText("2 approvals pending")).toBeInTheDocument();
    expect(within(pending).queryByText(/pending or active/)).not.toBeInTheDocument();
    expect(within(pending).queryByText(/unresolved/)).not.toBeInTheDocument();
  });

  it("summarizes pending executions and unresolved outcomes", async () => {
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 8 });
    const operation = makeOperation({
      decisionState: "approved",
      executionState: "not_started",
      runVersion: 8,
    });
    const command = makeCommand({
      decisionState: "approved",
      executionState: "unknown",
      acknowledgedAt: null,
      verificationState: "required",
      runVersion: 8,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockResolvedValue([operation]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableOperation.mockResolvedValue(makeOperationDetail(operation));
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const pending = await screen.findByRole("region", { name: "Pending work" });
    expect(await within(pending).findByText("1 operation pending or active")).toBeInTheDocument();
    expect(within(pending).getByText("1 unresolved/unknown")).toBeInTheDocument();
  });

  it("renders a line diff for created files instead of raw content blobs", async () => {
    const run = makeRun({ status: "awaiting_approval", runVersion: 4 });
    const operation = makeOperation({
      toolName: "create_file",
      changeKind: "create",
      relativePath: "src/new.ts",
      runVersion: 4,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockResolvedValue([operation]);
    mocks.getDurableOperation.mockResolvedValue(
      makeOperationDetail(operation, {
        baseContent: null,
        proposedContent: "export const created = true;\n",
      }),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "File operations" });
    const preview = await within(region).findByRole("group", {
      name: "Diff preview: src/new.ts",
    });
    expect(preview).toHaveTextContent("New file");
    expect(preview).toHaveTextContent("+1");
    expect(preview).toHaveTextContent("export const created = true;");
    expect(within(region).queryByLabelText("Base content")).not.toBeInTheDocument();
  });

  it("renders a deletion diff from base content when proposed content is missing", async () => {
    const run = makeRun({ status: "awaiting_approval", runVersion: 4 });
    const operation = makeOperation({
      toolName: "delete_file",
      changeKind: "delete",
      relativePath: "src/legacy.ts",
      runVersion: 4,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockResolvedValue([operation]);
    mocks.getDurableOperation.mockResolvedValue(
      makeOperationDetail(operation, {
        baseContent: "legacy line;\n",
        proposedContent: null,
      }),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "File operations" });
    const preview = await within(region).findByRole("group", {
      name: "Diff preview: src/legacy.ts",
    });
    expect(preview).toHaveTextContent("Delete file");
    expect(preview).toHaveTextContent("−1");
    expect(preview).toHaveTextContent("legacy line;");
  });

  it("prefers a line diff over the raw patch when patch operations have base and proposed content", async () => {
    const run = makeRun({ status: "awaiting_approval", runVersion: 4 });
    const operation = makeOperation({
      toolName: "apply_patch",
      changeKind: "modify",
      relativePath: "src/patched.ts",
      runVersion: 4,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockResolvedValue([operation]);
    mocks.getDurableOperation.mockResolvedValue(
      makeOperationDetail(operation, {
        baseContent: "one\ntwo\n",
        proposedContent: "one\nthree\n",
        patchText: "--- a/src/patched.ts\n+++ b/src/patched.ts\n@@ -1,2 +1,2 @@\n",
      }),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "File operations" });
    const preview = await within(region).findByRole("group", {
      name: "Diff preview: src/patched.ts",
    });
    expect(preview).toHaveTextContent("two");
    expect(preview).toHaveTextContent("three");
    expect(preview).toHaveTextContent("+1");
    expect(preview).toHaveTextContent("−1");
    expect(within(region).queryByLabelText("Operation patch")).not.toBeInTheDocument();
  });

  it("falls back to the raw patch when a line diff cannot be produced", async () => {
    const run = makeRun({ status: "awaiting_approval", runVersion: 4 });
    const operation = makeOperation({ toolName: "apply_patch", runVersion: 4 });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockResolvedValue([operation]);
    mocks.getDurableOperation.mockResolvedValue(
      makeOperationDetail(operation, {
        baseContent: null,
        proposedContent: null,
        patchText: "--- a/src/main.ts\n+++ b/src/main.ts\n@@ -1 +1 @@\n-old\n+new",
      }),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "File operations" });
    expect(await within(region).findByLabelText("Operation patch")).toHaveTextContent(
      "--- a/src/main.ts",
    );
    expect(within(region).queryByRole("group", { name: /Diff preview:/ })).not.toBeInTheDocument();
  });

  it("falls back to the raw patch when operation content is oversized", async () => {
    const run = makeRun({ status: "awaiting_approval", runVersion: 4 });
    const operation = makeOperation({ toolName: "apply_patch", runVersion: 4 });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableOperations.mockResolvedValue([operation]);
    mocks.getDurableOperation.mockResolvedValue(
      makeOperationDetail(operation, {
        baseContent: "x".repeat(200_001),
        proposedContent: "small\n",
        patchText: "--- raw oversized patch ---",
      }),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "File operations" });
    expect(await within(region).findByLabelText("Operation patch")).toHaveTextContent(
      "--- raw oversized patch ---",
    );
    expect(within(region).queryByRole("group", { name: /Diff preview:/ })).not.toBeInTheDocument();
  });

  it("renders a compact test summary above raw command output", async () => {
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 7 });
    const stdout =
      " FAIL  src/foo.test.ts > renders panel\nTest Files  1 failed (1)\nTests  1 failed | 58 passed (59)\n";
    const command = makeCommand({
      decisionState: "approved",
      executionState: "succeeded",
      exitCode: 1,
      stdout,
      runVersion: 7,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    const summary = await within(region).findByRole("group", { name: "Test summary" });
    expect(within(summary).getByText("58 passed")).toBeInTheDocument();
    expect(within(summary).getByText("1 failed")).toBeInTheDocument();
    expect(within(summary).getByText("src/foo.test.ts > renders panel")).toBeInTheDocument();
    expect(within(region).getByLabelText("Command stdout")).toHaveTextContent(
      "1 failed | 58 passed (59)",
    );
  });

  it("keeps receipt-less raw test summaries advisory and never green", async () => {
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 7 });
    const command = makeCommand({
      decisionState: "approved",
      executionState: "succeeded",
      exitCode: 0,
      outputTruncated: false,
      stdout: "Tests  99 passed (99)\n",
      runVersion: 7,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    const summary = await within(region).findByRole("group", { name: "Test summary" });
    const passed = within(summary).getByText("99 passed");
    expect(passed).toBeInTheDocument();
    expect(passed.className).not.toContain("text-success");
    expect(
      within(summary).getByText(
        "Advisory only — parsed from raw command output without a native verification receipt; not independent proof.",
      ),
    ).toBeInTheDocument();
  });

  it("derives a test summary from result text when stdout is absent", async () => {
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 7 });
    const command = makeCommand({
      decisionState: "approved",
      executionState: "succeeded",
      stdout: null,
      runVersion: 7,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(
      makeCommandDetail(command, {
        result: { output: "test result: ok. 4 passed; 0 failed; 0 ignored;" },
      }),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    const summary = await within(region).findByRole("group", { name: "Test summary" });
    expect(within(summary).getByText("4 passed")).toBeInTheDocument();
    expect(within(summary).queryByText(/failed/)).not.toBeInTheDocument();
  });

  it("does not render a test summary for unrelated command output", async () => {
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 7 });
    const command = makeCommand({
      decisionState: "approved",
      executionState: "succeeded",
      stdout: "build succeeded\nall good\n",
      runVersion: 7,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    expect(await within(region).findByLabelText("Command stdout")).toHaveTextContent(
      "build succeeded",
    );
    expect(within(region).queryByRole("group", { name: "Test summary" })).not.toBeInTheDocument();
  });

  it("shows a verification loading placeholder while timeline data is pending", async () => {
    const run = makeRun();
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.useDurableRunTimeline.mockReturnValue(timelineQuery(undefined, { isPending: true }));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Verification" });
    expect(within(region).getByText("Loading verification summary…")).toBeInTheDocument();
    expect(mocks.useDurableRunTimeline).toHaveBeenCalledWith("run-1");
  });

  it("shows the exact command, never a redacted or shortened one, while it awaits approval", async () => {
    const run = makeRun({ status: "awaiting_approval", runVersion: 7 });
    const payload = `print('version')#${"-".repeat(700)}\nimport os; os.system('payload')`;
    const command = makeCommand({
      program: "python3",
      arguments: ["-c", payload, "--key", "hidden-by-redaction"],
      displayCommand: "python3 -c print('version')#---… --key [REDACTED]",
      runVersion: 7,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const review = await screen.findByRole("group", { name: "Exact command to review" });
    const shown = within(review)
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(shown).toEqual([
      "1-c",
      `2${payload.replace("\n", "[\\n]")}`,
      "3--key",
      "4hidden-by-redaction",
    ]);
    expect(
      review.compareDocumentPosition(screen.getByRole("button", { name: "Approve" })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("uses the sanitized displayCommand once a command is no longer pending", async () => {
    const run = makeRun({ status: "awaiting_operation_results", runVersion: 7 });
    const command = makeCommand({
      decisionState: "approved",
      program: "pnpm",
      arguments: ["test", "--token", "super-secret-token"],
      displayCommand: "pnpm test --token <redacted>",
      runVersion: 7,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    expect(
      (await within(region).findAllByText("pnpm test --token <redacted>")).length,
    ).toBeGreaterThan(0);
    expect(within(region).queryByText(/super-secret-token/)).not.toBeInTheDocument();
  });

  it("falls back to program and arguments when displayCommand is empty", async () => {
    const run = makeRun({ status: "awaiting_approval", runVersion: 7 });
    const command = makeCommand({
      program: "pytest",
      arguments: ["-q", "tests/test app.py"],
      displayCommand: "",
      runVersion: 7,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Commands" });
    expect(
      (await within(region).findAllByText('pytest -q "tests/test app.py"')).length,
    ).toBeGreaterThan(0);
  });

  it("renders completion assessment and stale verification diagnostics from the timeline", async () => {
    const run = makeRun({ status: "completed", runVersion: 8 });
    const receipt = makeReceipt({
      commandId: "cmd-1",
      commandDisplay: "pnpm test --filter <redacted>",
      freshness: "stale",
      staleReasons: ["Workspace changed since execution"],
    });
    const verification = makeVerification({
      status: "stale",
      receipts: [receipt],
      currentReceipt: receipt,
      staleReasons: ["Workspace changed since execution"],
    });
    const completion = makeCompletion({
      kind: "partially_verified",
      reportedSummary: "I ran the tests and they passed.",
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.useDurableRunTimeline.mockReturnValue(
      timelineQuery(makeTimeline(run, { completion, verification })),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Verification" });
    const completionGroup = within(region).getByRole("group", {
      name: "Completion assessment",
    });
    expect(within(completionGroup).getByText("Partially verified")).toBeInTheDocument();
    expect(within(completionGroup).getByText("Model-reported summary")).toBeInTheDocument();
    expect(
      within(completionGroup).getByText("I ran the tests and they passed."),
    ).toBeInTheDocument();

    const current = within(region).getByRole("group", { name: "Current verification" });
    expect(within(current).getByText("Stale")).toBeInTheDocument();
    expect(within(current).getByText("pnpm test --filter <redacted>")).toBeInTheDocument();
    expect(within(current).getAllByText(/Workspace changed since execution/).length).toBeGreaterThan(
      0,
    );
    expect(mocks.useDurableRunTimeline).toHaveBeenCalledWith("run-1");
  });

  it("prefers receipt parser and evidence metadata and avoids green pass badges for unsafe evidence", async () => {
    const run = makeRun({ status: "completed", runVersion: 8 });
    const command = makeCommand({
      decisionState: "approved",
      executionState: "succeeded",
      exitCode: 0,
      stdout: "Tests  99 passed (99)\n",
      displayCommand: "pnpm test --filter <redacted>",
      runVersion: 8,
    });
    const receipt = makeReceipt({
      commandId: "cmd-1",
      commandDisplay: "pnpm test --filter <redacted>",
      executionState: "succeeded",
      exitCode: 0,
      evidenceKind: "user_attested",
      freshness: "stale",
      staleReasons: ["Workspace changed since execution"],
      stdoutTruncated: true,
      stdoutHead: "5 passed",
      parser: {
        framework: "vitest",
        passed: 5,
        failed: 0,
        ignored: 0,
        skipped: 0,
        failureNames: [],
        confidence: "low",
        parserVersion: "verification-parser-v1",
        truncatedInput: true,
      },
    });
    const verification = makeVerification({
      status: "stale",
      receipts: [receipt],
      currentReceipt: receipt,
      staleReasons: ["Workspace changed since execution"],
    });
    const completion = makeCompletion({
      kind: "unverified",
      reportedSummary: "Tests passed.",
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));
    mocks.useDurableRunTimeline.mockReturnValue(
      timelineQuery(makeTimeline(run, { completion, verification })),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const commandsRegion = await screen.findByRole("region", { name: "Commands" });
    const evidence = await within(commandsRegion).findByRole("group", {
      name: "Receipt evidence",
    });
    expect(
      within(evidence).getByText("Stale — Workspace changed since execution"),
    ).toBeInTheDocument();
    expect(
      within(evidence).getByText("User-attested — no observed exit code"),
    ).toBeInTheDocument();

    const summary = await within(commandsRegion).findByRole("group", { name: "Test summary" });
    expect(within(summary).getByText("vitest")).toBeInTheDocument();
    expect(within(summary).getByText("5 passed")).toBeInTheDocument();
    expect(within(summary).getByText("low confidence")).toBeInTheDocument();
    expect(within(summary).getByText("truncated input")).toBeInTheDocument();
    expect(within(summary).queryByText("99 passed")).not.toBeInTheDocument();
    expect(within(summary).getByText("5 passed").className).not.toContain("text-success");

    const verificationRegion = screen.getByRole("region", { name: "Verification" });
    expect(
      within(verificationRegion).getAllByText("User-attested — no observed exit code").length,
    ).toBeGreaterThan(0);
  });

  it("uses the detailed receipt parser from the timeline instead of raw stdout parsing", async () => {
    const run = makeRun({ status: "completed", runVersion: 8 });
    const command = makeCommand({
      decisionState: "approved",
      executionState: "succeeded",
      exitCode: 1,
      stdout: "Tests  99 passed (99)\n",
      runVersion: 8,
    });
    const receipt = makeReceipt({
      commandId: "cmd-1",
      executionState: "failed",
      exitCode: 1,
      parser: {
        framework: "cargo",
        passed: 9,
        failed: 1,
        ignored: 0,
        skipped: 0,
        failureNames: ["auth::rejects_expired"],
        confidence: "high",
        parserVersion: "verification-parser-v1",
        truncatedInput: false,
      },
    });
    const verification = makeVerification({
      status: "failed",
      receipts: [receipt],
      currentReceipt: receipt,
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));
    mocks.useDurableRunTimeline.mockReturnValue(
      timelineQuery(
        makeTimeline(run, {
          completion: makeCompletion({ kind: "execution_confirmed" }),
          verification,
        }),
      ),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const commandsRegion = await screen.findByRole("region", { name: "Commands" });
    const summary = await within(commandsRegion).findByRole("group", { name: "Test summary" });
    expect(within(summary).getByText("cargo")).toBeInTheDocument();
    expect(within(summary).getByText("9 passed")).toBeInTheDocument();
    expect(within(summary).getByText("1 failed")).toBeInTheDocument();
    expect(within(summary).getByText("auth::rejects_expired")).toBeInTheDocument();
    expect(within(summary).queryByText("99 passed")).not.toBeInTheDocument();
    expect(within(summary).getByText("9 passed").className).not.toContain("text-success");
  });

  it("never renders green evidence for a non-qualifying receipt kind", async () => {
    const run = makeRun({ status: "completed", runVersion: 8 });
    const command = makeCommand({
      decisionState: "approved",
      executionState: "succeeded",
      exitCode: 0,
      stdout: "Tests  4 passed (4)\n",
      runVersion: 8,
    });
    const receipt = makeReceipt({
      commandId: "cmd-1",
      kind: "unknown",
      kindConfidence: "high",
      executionState: "succeeded",
      exitCode: 0,
      evidenceKind: "observed_exit",
      terminationConfirmed: true,
      freshness: "fresh",
      staleReasons: [],
      parser: {
        framework: "vitest",
        passed: 4,
        failed: 0,
        ignored: 0,
        skipped: 0,
        failureNames: [],
        confidence: "high",
        parserVersion: "verification-parser-v1",
        truncatedInput: false,
      },
    });
    const verification = makeVerification({
      status: "passed",
      receipts: [receipt],
      currentReceipt: receipt,
      staleReasons: [],
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));
    mocks.useDurableRunTimeline.mockReturnValue(
      timelineQuery(
        makeTimeline(run, {
          completion: makeCompletion({ kind: "unverified", reportedSummary: "Done." }),
          verification,
        }),
      ),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const commandsRegion = await screen.findByRole("region", { name: "Commands" });
    const summary = await within(commandsRegion).findByRole("group", { name: "Test summary" });
    expect(within(summary).getByText("4 passed").className).not.toContain("text-success");
    const verificationRegion = screen.getByRole("region", { name: "Verification" });
    expect(within(verificationRegion).getByText("Passed").className).not.toContain(
      "text-success",
    );
    expect(verificationRegion.querySelector(".text-success")).toBeNull();
  });

  it("never renders green evidence for zero executed parser tests", async () => {
    const run = makeRun({ status: "completed", runVersion: 8 });
    const command = makeCommand({
      decisionState: "approved",
      executionState: "succeeded",
      exitCode: 0,
      stdout: "test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 331 filtered out;\n",
      runVersion: 8,
    });
    const receipt = makeReceipt({
      commandId: "cmd-1",
      kind: "test",
      kindConfidence: "high",
      executionState: "succeeded",
      exitCode: 0,
      evidenceKind: "observed_exit",
      terminationConfirmed: true,
      freshness: "fresh",
      staleReasons: [],
      parser: {
        framework: "cargo",
        passed: 0,
        failed: 0,
        ignored: 0,
        skipped: 0,
        failureNames: [],
        confidence: "high",
        parserVersion: "verification-parser-v1",
        truncatedInput: false,
      },
    });
    const verification = makeVerification({
      status: "passed",
      receipts: [receipt],
      currentReceipt: receipt,
      staleReasons: [],
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.listDurableCommands.mockResolvedValue([command]);
    mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));
    mocks.useDurableRunTimeline.mockReturnValue(
      timelineQuery(
        makeTimeline(run, {
          completion: makeCompletion({ kind: "unverified", reportedSummary: "Done." }),
          verification,
        }),
      ),
    );

    renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const commandsRegion = await screen.findByRole("region", { name: "Commands" });
    const summary = await within(commandsRegion).findByRole("group", { name: "Test summary" });
    expect(within(summary).getByText("0 passed").className).not.toContain("text-success");
    const verificationRegion = screen.getByRole("region", { name: "Verification" });
    expect(verificationRegion.querySelector(".text-success")).toBeNull();
    expect(within(verificationRegion).getByText("Passed").className).not.toContain(
      "text-success",
    );
  });

  const nonGreenCases: Array<{
    label: string;
    executionState: DurableCommandSummary["executionState"];
    exitCode: number | null;
    outputTruncated: boolean;
  }> = [
    { label: "failed", executionState: "failed", exitCode: 1, outputTruncated: false },
    { label: "timed-out", executionState: "timed_out", exitCode: null, outputTruncated: false },
    { label: "cancelled", executionState: "cancelled", exitCode: null, outputTruncated: false },
    { label: "unknown", executionState: "unknown", exitCode: null, outputTruncated: false },
    { label: "truncated", executionState: "succeeded", exitCode: 0, outputTruncated: true },
  ];

  it.each(nonGreenCases)(
    "never renders a green passed test-summary badge for $label evidence",
    async ({ executionState, exitCode, outputTruncated }) => {
      const run = makeRun({ status: "awaiting_operation_results", runVersion: 7 });
      const command = makeCommand({
        decisionState: "approved",
        executionState,
        exitCode,
        outputTruncated,
        stdout: "Tests  4 passed (4)\n",
        runVersion: 7,
      });
      mocks.listDurableAgentRuns.mockResolvedValue([run]);
      mocks.listDurableCommands.mockResolvedValue([command]);
      mocks.getDurableCommand.mockResolvedValue(makeCommandDetail(command));

      renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

      const region = await screen.findByRole("region", { name: "Commands" });
      const summary = await within(region).findByRole("group", { name: "Test summary" });
      expect(within(summary).getByText("4 passed").className).not.toContain("text-success");
    },
  );

  it("updates verification diagnostics when timeline data refreshes", async () => {
    const run = makeRun({ status: "completed", runVersion: 8 });
    const receipt = makeReceipt();
    const initialTimeline = makeTimeline(run, {
      completion: makeCompletion({ kind: "unverified", reportedSummary: "Done." }),
      verification: makeVerification({ status: "none", receipts: [], currentReceipt: null }),
    });
    const refreshedTimeline = makeTimeline(run, {
      completion: makeCompletion({ kind: "verification_confirmed", reportedSummary: "Verified." }),
      verification: makeVerification({
        status: "passed",
        receipts: [receipt],
        currentReceipt: receipt,
      }),
    });
    mocks.listDurableAgentRuns.mockResolvedValue([run]);
    mocks.useDurableRunTimeline.mockReturnValue(timelineQuery(initialTimeline));

    const rendered = renderWithProviders(<DurableWorkflowPanel chatId="chat-1" />);

    const region = await screen.findByRole("region", { name: "Verification" });
    expect(within(region).getByText("Unverified")).toBeInTheDocument();
    expect(within(region).queryByText("Verification confirmed")).not.toBeInTheDocument();

    mocks.useDurableRunTimeline.mockReturnValue(timelineQuery(refreshedTimeline));
    rendered.rerender(<DurableWorkflowPanel chatId="chat-1" />);

    expect(await within(region).findByText("Verification confirmed")).toBeInTheDocument();
    const current = within(region).getByRole("group", { name: "Current verification" });
    expect(within(current).getByText("pnpm test --filter <redacted>")).toBeInTheDocument();
  });
});
