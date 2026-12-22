import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DurableRunActivity } from "@/components/durable/durable-run-activity";
import { renderWithProviders } from "@/test/utils";
import type {
  CompletionAssessment,
  DurableAgentRun,
  DurableRunTimeline,
  ParsedTestSummary,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

const mocks = vi.hoisted(() => ({
  cancelAgentRun: vi.fn(),
  mergeDurableRunIntoCache: vi.fn(),
  invalidateDurableWorkflow: vi.fn(),
}));

vi.mock("@/services/durable-agent", () => ({
  cancelAgentRun: mocks.cancelAgentRun,
}));

vi.mock("@/hooks/use-active-durable-run", () => ({
  mergeDurableRunIntoCache: mocks.mergeDurableRunIntoCache,
}));

vi.mock("@/hooks/use-durable-workflow", () => ({
  invalidateDurableWorkflow: mocks.invalidateDurableWorkflow,
}));

function makeRun(overrides: Partial<DurableAgentRun> = {}): DurableAgentRun {
  return {
    id: "run-1",
    chatId: "chat-1",
    projectId: "project-1",
    goal: "Inspect the authentication flow",
    mode: "agent",
    workflowKind: "durable",
    status: "executing_model",
    provider: "openai",
    modelId: "model-1",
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
    stepCount: 0,
    leaseOwner: null,
    leaseEpoch: 0,
    leaseExpiresAt: null,
    runVersion: 4,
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
    updatedAt: 2,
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
    verification: {
      status: "none",
      receipts: [],
      currentReceipt: null,
      staleReasons: [],
    },
    ...overrides,
  };
}

function makeParser(overrides: Partial<ParsedTestSummary> = {}): ParsedTestSummary {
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
    startedAt: 1_700_000_000_000,
    finishedAt: 1_700_000_005_000,
    durationMs: 5_000,
    stdoutChars: 64,
    stderrChars: 0,
    stdoutTruncated: false,
    stderrTruncated: false,
    stdoutHead: "Tests  3 passed (3)",
    stdoutTail: "Tests  3 passed (3)",
    stderrHead: "",
    stderrTail: "",
    omittedOutput: false,
    outputPreviewVersion: "head-tail-v1",
    parser: makeParser(),
    fingerprintBefore: "fp-0",
    fingerprintAfter: "fp-1",
    fingerprintCoverage: "bounded",
    freshness: "fresh",
    staleReasons: [],
    evidenceKind: "observed_exit",
    ...overrides,
  };
}

function makeVerification(overrides: Partial<VerificationSummary> = {}): VerificationSummary {
  const receipt = overrides.currentReceipt ?? makeReceipt();
  return {
    status: "passed",
    receipts: [receipt],
    currentReceipt: receipt,
    staleReasons: [],
    ...overrides,
  };
}

function makeCompletion(overrides: Partial<CompletionAssessment> = {}): CompletionAssessment {
  return {
    kind: "verification_confirmed",
    reportedSummary: "All tests passed.",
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
        parser: makeParser(),
        freshness: "fresh",
        staleReasons: [],
        finishedAt: 1_700_000_005_000,
      },
    ],
    staleReasons: [],
    blockers: [],
    assessedAt: 1_700_000_005_000,
    runVersion: 4,
    checkpointSeq: 1,
    workspaceFingerprintAtAssessment: "fp-1",
    fingerprintCoverage: "bounded",
    ...overrides,
  };
}

describe("DurableRunActivity", () => {
  beforeEach(() => {
    mocks.cancelAgentRun.mockReset();
    mocks.mergeDurableRunIntoCache.mockReset().mockResolvedValue(undefined);
    mocks.invalidateDurableWorkflow.mockReset().mockResolvedValue(undefined);
  });

  it("renders nothing when there is no durable run", () => {
    renderWithProviders(<DurableRunActivity run={null} />);

    expect(screen.queryByRole("region", { name: "Agent run activity" })).not.toBeInTheDocument();
  });

  it("shows status, goal, budgets, latest recorded plan, blockers, and bounded activity", () => {
    const limits = {
      maxSteps: 6,
      maxContextChars: 60_000,
      maxToolCalls: 20,
      toolTimeoutMs: 30_000,
      maxDuplicateToolCalls: 3,
      requirePlan: true,
    };
    const run = makeRun({
      status: "executing_model",
      stepsUsed: 2,
      toolCallsUsed: 3,
      loopLimits: limits,
      plan: ["Fallback plan step"],
    });
    const timeline = makeTimeline(run, {
      limits,
      planRevisions: [
        { seq: 1, recordedAt: 1, steps: ["Old plan step"], replaced: false },
        { seq: 2, recordedAt: 2, steps: ["Inspect auth module", "Patch handler"], replaced: true },
      ],
      pending: {
        pendingApprovals: 2,
        pendingExecutions: 1,
        unknownCount: 3,
        interrupted: false,
      },
      activity: [
        {
          id: "activity-1",
          kind: "tool",
          title: "read_file",
          detail: "src/auth.ts",
          status: "ok",
          timestamp: Date.UTC(2026, 0, 1, 12, 0, 0),
        },
        {
          id: "activity-2",
          kind: "status",
          title: "Large output",
          detail: `${"x".repeat(600)}END_MARKER`,
          status: "warning",
          timestamp: Date.UTC(2026, 0, 1, 12, 0, 1),
        },
      ],
    });

    renderWithProviders(<DurableRunActivity run={run} timeline={timeline} />);

    const region = screen.getByRole("region", { name: "Agent run activity" });
    expect(within(region).getByText("Inspect the authentication flow")).toBeInTheDocument();
    expect(within(region).getByText("Status: Executing model")).toBeInTheDocument();
    expect(within(region).getByText("executing_model")).toBeInTheDocument();
    expect(within(region).getByText("2 / 6")).toBeInTheDocument();
    expect(within(region).getByText("3 / 20")).toBeInTheDocument();
    expect(within(region).getByText("60,000 chars")).toBeInTheDocument();

    const planList = within(region).getByRole("list", { name: "Recorded plan steps" });
    expect(within(region).getByText("Recorded plan (informational)")).toBeInTheDocument();
    expect(within(region).getByText(/does not track per-step completion/i)).toBeInTheDocument();
    expect(within(planList).getByText("Inspect auth module")).toBeInTheDocument();
    expect(within(planList).getByText("Patch handler")).toBeInTheDocument();
    expect(within(planList).queryByText("Old plan step")).not.toBeInTheDocument();
    expect(within(planList).queryByText(/completed/i)).not.toBeInTheDocument();

    const activityList = within(region).getByRole("list", { name: "Run activity" });
    expect(within(activityList).getByText("read_file")).toBeInTheDocument();
    expect(within(activityList).getByText("src/auth.ts")).toBeInTheDocument();
    expect(within(activityList).getByText("ok")).toBeInTheDocument();
    expect(within(activityList).getByText("Large output")).toBeInTheDocument();
    expect(activityList).not.toHaveTextContent("END_MARKER");

    expect(screen.getByText("Pending approvals").nextElementSibling).toHaveTextContent("2");
    expect(screen.getByText("Pending executions").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText("Unknown outcomes").nextElementSibling).toHaveTextContent("3");
    expect(screen.getByText("Interrupted").nextElementSibling).toHaveTextContent("No");

    const blockers = screen.getByRole("list", { name: "Pending blockers" });
    expect(within(blockers).getByText("2 pending approvals awaiting review")).toBeInTheDocument();
    expect(within(blockers).getByText("1 pending execution awaiting result")).toBeInTheDocument();
    expect(within(blockers).getByText("3 unknown outcomes needing review")).toBeInTheDocument();
  });

  it("falls back to the run plan, shows completion summary, and does not imply step completion", () => {
    const run = makeRun({
      status: "completed",
      plan: ["Inspect files", "Apply patch"],
      planRecorded: true,
      summary: "The authentication flow is documented.",
    });

    renderWithProviders(<DurableRunActivity run={run} />);

    const planList = screen.getByRole("list", { name: "Recorded plan steps" });
    expect(within(planList).getByText("Inspect files")).toBeInTheDocument();
    expect(within(planList).getByText("Apply patch")).toBeInTheDocument();
    expect(within(planList).queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByText("The authentication flow is documented.")).toBeInTheDocument();
  });

  it("shows legacy completed runs as unverified and separates the model-reported summary", () => {
    const run = makeRun({
      status: "completed",
      summary: "All tests passed and the feature is verified.",
    });

    renderWithProviders(<DurableRunActivity run={run} />);

    const badge = screen.getByText("Run completed · Unverified");
    expect(badge).toBeInTheDocument();
    expect(badge).not.toHaveClass("text-success");
    expect(screen.getByText("Model-reported summary")).toBeInTheDocument();
    expect(
      screen.getByText("Reported by the model — not verified by evidence."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("All tests passed and the feature is verified."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Verification passed/)).not.toBeInTheDocument();

    const verification = screen.getByRole("region", { name: "Run verification summary" });
    expect(within(verification).getByText("Unverified")).toBeInTheDocument();
    expect(
      within(verification).getByText("Verification details are unavailable for this run."),
    ).toBeInTheDocument();
  });

  it("shows a scoped verification-confirmed completion and opens the verification panel", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "completed", runVersion: 4 });
    const timeline = makeTimeline(run, {
      completion: makeCompletion(),
      verification: makeVerification(),
    });
    const onOpenWorkflow = vi.fn();

    renderWithProviders(
      <DurableRunActivity run={run} timeline={timeline} onOpenWorkflow={onOpenWorkflow} />,
    );

    const badge = screen.getByText("Run completed · Verification passed");
    expect(badge).toHaveClass("text-success");
    const verification = screen.getByRole("region", { name: "Run verification summary" });
    expect(within(verification).getByText("Passed")).toBeInTheDocument();
    expect(within(verification).getByText("1 check")).toBeInTheDocument();
    expect(within(verification).getByText("pnpm test")).toBeInTheDocument();
    expect(within(verification).getByText("exit 0")).toBeInTheDocument();
    expect(within(verification).getByText("3 passed")).toBeInTheDocument();
    expect(within(verification).getByText(/Verification passed · 1 check/)).toBeInTheDocument();
    expect(within(verification).getByText(/other behavior is not verified/i)).toBeInTheDocument();

    expect(screen.getByText("Model-reported summary")).toBeInTheDocument();
    expect(screen.getByText("All tests passed.")).toBeInTheDocument();

    await user.click(within(verification).getByRole("button", { name: "Review verification" }));
    expect(onOpenWorkflow).toHaveBeenCalledTimes(1);
  });

  it("shows failed verification with a failed-check CTA and never claims tests passed", async () => {
    const user = userEvent.setup();
    const run = makeRun({
      status: "completed",
      summary: "All tests passed.",
    });
    const failedReceipt = makeReceipt({
      executionState: "failed",
      exitCode: 1,
      stderrTail: "FAIL src/auth.test.ts",
      parser: makeParser({
        passed: 3,
        failed: 1,
        failureNames: ["auth rejects expired token"],
      }),
    });
    const timeline = makeTimeline(run, {
      completion: makeCompletion({
        kind: "partially_verified",
        reportedSummary: "All tests passed.",
      }),
      verification: {
        status: "failed",
        receipts: [failedReceipt],
        currentReceipt: failedReceipt,
        staleReasons: ["execution_not_successful"],
      },
    });
    const onOpenWorkflow = vi.fn();

    renderWithProviders(
      <DurableRunActivity run={run} timeline={timeline} onOpenWorkflow={onOpenWorkflow} />,
    );

    const badge = screen.getByText("Run completed · Partially verified");
    expect(badge).toHaveClass("text-warning");
    expect(screen.queryByText("Run completed · Verification passed")).not.toBeInTheDocument();
    expect(screen.getByText("All tests passed.")).toBeInTheDocument();
    expect(screen.getByText("Reported by the model — not verified by evidence.")).toBeInTheDocument();

    const verification = screen.getByRole("region", { name: "Run verification summary" });
    expect(within(verification).getAllByText("Failed").length).toBeGreaterThan(0);
    expect(within(verification).getByText("exit 1")).toBeInTheDocument();
    expect(within(verification).getByText("auth rejects expired token")).toBeInTheDocument();
    expect(within(verification).getByText(/FAIL src\/auth\.test\.ts/)).toBeInTheDocument();
    expect(within(verification).queryByText("Passed")).not.toBeInTheDocument();

    await user.click(
      within(verification).getByRole("button", { name: "Review failed check" }),
    );
    expect(onOpenWorkflow).toHaveBeenCalledTimes(1);
  });

  it("downgrades verification_confirmed when evidence is attested and never shows green passed", () => {
    const run = makeRun({ status: "completed", runVersion: 4 });
    const attested = makeReceipt({
      executionState: "unknown",
      evidenceKind: "user_attested",
      exitCode: null,
      terminationConfirmed: false,
      freshness: "unknown",
      staleReasons: ["user_attested"],
      parser: null,
    });
    const timeline = makeTimeline(run, {
      completion: makeCompletion(),
      verification: {
        status: "passed",
        receipts: [attested],
        currentReceipt: attested,
        staleReasons: [],
      },
    });

    renderWithProviders(<DurableRunActivity run={run} timeline={timeline} />);

    const badge = screen.getByText("Run completed · Partially verified");
    expect(badge).not.toHaveClass("text-success");
    expect(screen.queryByText("Run completed · Verification passed")).not.toBeInTheDocument();
    const verification = screen.getByRole("region", { name: "Run verification summary" });
    expect(within(verification).getByText("Unverified")).toBeInTheDocument();
    expect(
      within(verification).getByText("User-attested — no observed exit code"),
    ).toBeInTheDocument();
    expect(within(verification).queryByText("Passed")).not.toBeInTheDocument();
  });

  it("shows execution-confirmed and partial labels without claiming verified completion", () => {
    const run = makeRun({ status: "completed", runVersion: 4 });
    const executionOnly = makeTimeline(run, {
      completion: makeCompletion({ kind: "execution_confirmed", verificationResults: [] }),
      verification: { status: "none", receipts: [], currentReceipt: null, staleReasons: [] },
    });
    const { rerender } = renderWithProviders(
      <DurableRunActivity run={run} timeline={executionOnly} />,
    );

    expect(screen.getByText("Run completed · Execution confirmed")).toBeInTheDocument();
    const verification = screen.getByRole("region", { name: "Run verification summary" });
    expect(within(verification).getByText("No verification")).toBeInTheDocument();
    expect(within(verification).getByText("No verification recorded for this run.")).toBeInTheDocument();
    expect(screen.queryByText(/Verification passed/)).not.toBeInTheDocument();

    const partial = makeTimeline(run, {
      completion: makeCompletion({ kind: "partially_verified" }),
      verification: makeVerification({
        status: "stale",
        staleReasons: ["workspace_changed_since_verification"],
        currentReceipt: makeReceipt({
          freshness: "stale",
          staleReasons: ["workspace_changed_since_verification"],
        }),
      }),
    });
    rerender(<DurableRunActivity run={run} timeline={partial} />);

    expect(screen.getByText("Run completed · Partially verified")).toBeInTheDocument();
    const staleVerification = screen.getByRole("region", { name: "Run verification summary" });
    expect(within(staleVerification).getByText("Stale")).toBeInTheDocument();
    expect(
      within(staleVerification).getByText("Stale evidence — re-verification required."),
    ).toBeInTheDocument();
    expect(
      within(staleVerification).getByText("Workspace changed since verification"),
    ).toBeInTheDocument();
  });

  it("keeps the status badge for active runs and does not show a completion label", () => {
    const run = makeRun({ status: "executing_model" });
    const timeline = makeTimeline(run, {
      verification: { status: "none", receipts: [], currentReceipt: null, staleReasons: [] },
    });

    renderWithProviders(<DurableRunActivity run={run} timeline={timeline} />);

    expect(screen.getByText("Executing model")).toBeInTheDocument();
    expect(screen.queryByText(/Run completed ·/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Run verification summary" }),
    ).not.toBeInTheDocument();
  });

  it("shows explicit cancelled, failed, and interrupted notices", () => {
    const cancelled = makeRun({ status: "cancelled" });
    const { rerender } = renderWithProviders(<DurableRunActivity run={cancelled} />);
    expect(screen.getByText("Run cancelled.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel run" })).not.toBeInTheDocument();

    const failed = makeRun({
      status: "failed",
      error: "Provider request failed",
      errorCode: "provider_request_failed",
    });
    rerender(<DurableRunActivity run={failed} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Run failed: Provider request failed (provider_request_failed)",
    );

    const interrupted = makeRun({ status: "interrupted" });
    rerender(<DurableRunActivity run={interrupted} />);
    expect(
      screen.getByText("Run interrupted — explicit resume may be available."),
    ).toBeInTheDocument();
  });

  it("shows paused review state and opens the workflow panel from the CTA", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_approval" });
    const timeline = makeTimeline(run, {
      pending: {
        pendingApprovals: 2,
        pendingExecutions: 0,
        unknownCount: 0,
        interrupted: false,
      },
    });
    const onOpenWorkflow = vi.fn();

    renderWithProviders(
      <DurableRunActivity run={run} timeline={timeline} onOpenWorkflow={onOpenWorkflow} />,
    );

    expect(
      screen.getByText("Paused — waiting for approval before continuing."),
    ).toBeInTheDocument();
    const review = screen.getByRole("button", { name: "Review approvals" });
    await user.click(review);
    expect(onOpenWorkflow).toHaveBeenCalledTimes(1);
  });

  it("cancels through the native host once, keeps the current status until confirmed, and merges the result", async () => {
    const run = makeRun({ status: "executing_model", runVersion: 4 });
    const updated = makeRun({
      status: "cancelled",
      runVersion: 5,
      updatedAt: 5,
      cancelRequestedAt: 3,
    });
    let resolveCancel: (value: DurableAgentRun) => void = () => {};
    const pendingCancel = new Promise<DurableAgentRun>((resolve) => {
      resolveCancel = resolve;
    });
    mocks.cancelAgentRun.mockReturnValue(pendingCancel);
    const onAfterCancel = vi.fn();

    renderWithProviders(<DurableRunActivity run={run} onAfterCancel={onAfterCancel} />);

    const cancelButton = screen.getByRole("button", { name: "Cancel run" });
    fireEvent.click(cancelButton);
    fireEvent.click(cancelButton);

    expect(mocks.cancelAgentRun).toHaveBeenCalledTimes(1);
    expect(mocks.cancelAgentRun).toHaveBeenCalledWith("run-1", 4);
    expect(cancelButton).toBeDisabled();
    expect(screen.getByText("Cancellation requested…")).toBeInTheDocument();
    expect(screen.getByText("Status: Executing model")).toBeInTheDocument();
    expect(screen.queryByText("Run cancelled.")).not.toBeInTheDocument();
    expect(mocks.mergeDurableRunIntoCache).not.toHaveBeenCalled();

    resolveCancel(updated);

    await waitFor(() => {
      expect(screen.getByText("Run cancelled.")).toBeInTheDocument();
    });
    expect(screen.getByText("Status: Cancelled")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel run" })).not.toBeInTheDocument();
    expect(onAfterCancel).toHaveBeenCalledTimes(1);
    expect(mocks.mergeDurableRunIntoCache).toHaveBeenCalledWith(expect.anything(), updated);
    expect(mocks.invalidateDurableWorkflow).toHaveBeenCalledWith(expect.anything(), {
      projectId: "project-1",
      chatId: "chat-1",
      runId: "run-1",
    });
  });

  it("shows cancel errors without optimistically marking the run cancelled", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "executing_model", runVersion: 4 });
    mocks.cancelAgentRun.mockRejectedValue(new Error("Native cancel failed"));

    renderWithProviders(<DurableRunActivity run={run} />);

    await user.click(screen.getByRole("button", { name: "Cancel run" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Native cancel failed");
    expect(screen.getByText("Status: Executing model")).toBeInTheDocument();
    expect(screen.queryByText("Run cancelled.")).not.toBeInTheDocument();
    expect(mocks.mergeDurableRunIntoCache).not.toHaveBeenCalled();
    expect(mocks.invalidateDurableWorkflow).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancel run" })).toBeEnabled();
  });

  it("reports unconfirmed cancellation when the native run remains active", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "executing_model", runVersion: 4 });
    const stillRunning = makeRun({
      status: "executing_model",
      runVersion: 5,
      updatedAt: 5,
      cancelRequestedAt: 3,
    });
    mocks.cancelAgentRun.mockResolvedValue(stillRunning);

    renderWithProviders(<DurableRunActivity run={run} />);

    await user.click(screen.getByRole("button", { name: "Cancel run" }));

    expect(
      await screen.findByText(
        "Cancellation could not be confirmed — run is still executing_model.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Run cancelled.")).not.toBeInTheDocument();
    expect(screen.getByText("Status: Executing model")).toBeInTheDocument();
    expect(mocks.mergeDurableRunIntoCache).toHaveBeenCalledWith(expect.anything(), stillRunning);
  });
});
