import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DurableChatVerificationSummary } from "@/components/durable/durable-chat-verification-summary";
import {
  completionPresentation,
  receiptHasGreenEligibleEvidence,
  verificationStatusMeta,
} from "@/components/durable/evidence";
import type {
  CompletionAssessment,
  ParsedTestSummary,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

const BASE_TIME = 1_700_000_000_000;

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
    startedAt: BASE_TIME,
    finishedAt: BASE_TIME + 5_000,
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
    reportedSummary: "Model claims everything is verified.",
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
        finishedAt: BASE_TIME + 5_000,
      },
    ],
    staleReasons: [],
    blockers: [],
    assessedAt: BASE_TIME + 5_000,
    runVersion: 4,
    checkpointSeq: 1,
    workspaceFingerprintAtAssessment: "fp-1",
    fingerprintCoverage: "bounded",
    ...overrides,
  };
}

describe("completionPresentation", () => {
  it("defaults a completed run without an assessment to unverified", () => {
    const presentation = completionPresentation(null, null);
    expect(presentation.label).toBe("Task finished, not checked");
    expect(presentation.variant).toBe("neutral");
  });

  it("labels execution confirmed and partially verified without claiming verification", () => {
    expect(completionPresentation(makeCompletion({ kind: "execution_confirmed" }), null)).toMatchObject(
      {
        label: "Task finished, not checked",
        variant: "neutral",
      },
    );
    const partial = completionPresentation(
      makeCompletion({ kind: "partially_verified" }),
      makeVerification({ status: "partial", currentReceipt: makeReceipt({ freshness: "unknown" }) }),
    );
    expect(partial.label).toBe("Task finished, checked in part");
    expect(partial.variant).toBe("warning");
  });

  it("says that only what the checks cover is confirmed", () => {
    const presentation = completionPresentation(
      makeCompletion(),
      makeVerification({ status: "passed", currentReceipt: makeReceipt() }),
    );
    expect(presentation.label).toBe("Task finished, checks passed");
    expect(presentation.variant).toBe("success");
    expect(presentation.note).toBe("Only what these checks cover is confirmed.");
  });

  it("never presents green verification for unattested, failed, truncated, or low-confidence evidence", () => {
    const unsafeReceipts = [
      makeReceipt({ evidenceKind: "user_attested", executionState: "unknown", exitCode: null }),
      makeReceipt({ evidenceKind: "timed_out", executionState: "timed_out", exitCode: null, timedOut: true }),
      makeReceipt({ evidenceKind: "cancelled", executionState: "cancelled", exitCode: null, cancelled: true }),
      makeReceipt({ evidenceKind: "unknown", executionState: "unknown", exitCode: null }),
      makeReceipt({ stdoutTruncated: true, omittedOutput: true }),
      makeReceipt({ parser: makeParser({ truncatedInput: true, confidence: "low" }) }),
      makeReceipt({ parser: makeParser({ confidence: "low" }) }),
      makeReceipt({ parser: makeParser({ failed: 1, passed: 2 }) }),
      makeReceipt({ exitCode: 1, executionState: "failed" }),
      makeReceipt({ staleReasons: ["workspace_changed_since_verification"], freshness: "stale" }),
      makeReceipt({ freshness: "unknown" }),
      makeReceipt({ kind: "unknown", kindConfidence: "low" }),
      makeReceipt({ kind: "unknown", kindConfidence: "high" }),
      makeReceipt({ kind: "format", kindConfidence: "high" }),
      makeReceipt({ parser: makeParser({ passed: 0, failed: 0 }) }),
    ];

    for (const receipt of unsafeReceipts) {
      expect(receiptHasGreenEligibleEvidence(receipt)).toBe(false);
      const verification = makeVerification({
        status: "passed",
        receipts: [receipt],
        currentReceipt: receipt,
      });
      const presentation = completionPresentation(makeCompletion(), verification);
      expect(presentation.variant).not.toBe("success");
      expect(presentation.label).not.toBe("Task finished, checks passed");
      expect(verificationStatusMeta("passed", false)).toEqual({
        label: "Not confirmed",
        variant: "warning",
      });
    }
  });
});

describe("DurableChatVerificationSummary", () => {
  it("shows no verification, a neutral state, and the review CTA", async () => {
    const user = userEvent.setup();
    const onReview = vi.fn();
    render(
      <DurableChatVerificationSummary
        completion={null}
        verification={{
          status: "none",
          receipts: [],
          currentReceipt: null,
          staleReasons: [],
        }}
        onReview={onReview}
      />,
    );

    const region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getByText("Not checked")).toBeInTheDocument();
    expect(within(region).getByText("No test or build confirms the result.")).toBeInTheDocument();
    expect(within(region).queryByText("Passed")).not.toBeInTheDocument();

    await user.click(within(region).getByRole("button", { name: "See the checks" }));
    expect(onReview).toHaveBeenCalledTimes(1);
  });

  it("shows a fresh passed verification with observed evidence and parser detail", () => {
    render(
      <DurableChatVerificationSummary
        completion={makeCompletion()}
        verification={makeVerification()}
      />,
    );

    const region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getByText("Passed")).toHaveClass("text-success");
    expect(within(region).getByText("1 check")).toBeInTheDocument();
    expect(within(region).getByText("pnpm test")).toBeInTheDocument();
    expect(within(region).getByText("Done, code 0")).toBeInTheDocument();
    expect(within(region).getByText("3 passed")).toBeInTheDocument();
    expect(
      within(region).getByText("Only what these checks cover is confirmed."),
    ).toBeInTheDocument();
    expect(within(region).queryByText(/recorded by you/)).not.toBeInTheDocument();
  });

  it("shows a failed check with failure names, failure tail, and a failed-check CTA", () => {
    const failedReceipt = makeReceipt({
      executionState: "failed",
      exitCode: 1,
      stderrTail: "AssertionError: expected 200\nTests  3 passed, 1 failed (4)\nFAIL src/auth.test.ts",
      parser: makeParser({
        passed: 3,
        failed: 1,
        failureNames: ["auth rejects expired token"],
      }),
    });
    const completion = makeCompletion({
      kind: "partially_verified",
      reportedSummary: "All tests passed.",
    });
    render(
      <DurableChatVerificationSummary
        completion={completion}
        verification={makeVerification({
          status: "failed",
          receipts: [failedReceipt],
          currentReceipt: failedReceipt,
          staleReasons: ["execution_not_successful"],
        })}
        onReview={vi.fn()}
      />,
    );

    const region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getByText("Failed")).toBeInTheDocument();
    expect(within(region).getByText("Failed, code 1")).toBeInTheDocument();
    expect(within(region).getByText("1 failed")).toBeInTheDocument();
    expect(within(region).getByText("auth rejects expired token")).toBeInTheDocument();
    expect(within(region).getByText(/FAIL src\/auth\.test\.ts/)).toBeInTheDocument();
    expect(within(region).getByText("At least one check failed.")).toBeInTheDocument();
    expect(
      within(region).getByRole("button", { name: "See the failed check" }),
    ).toBeInTheDocument();
    expect(within(region).queryByText("Passed")).not.toBeInTheDocument();
    expect(within(region).getByText("3 passed")).toBeInTheDocument();
    expect(within(region).queryByText("All tests passed.")).not.toBeInTheDocument();
  });

  it("distinguishes timeout from an exit-code failure", () => {
    const timedOutReceipt = makeReceipt({
      executionState: "timed_out",
      evidenceKind: "timed_out",
      exitCode: null,
      timedOut: true,
      terminationConfirmed: true,
      freshness: "unknown",
      staleReasons: ["timed_out"],
      parser: null,
      stdoutTail: "partial output before termination",
    });
    const { rerender } = render(
      <DurableChatVerificationSummary
        verification={{
          status: "partial",
          receipts: [timedOutReceipt],
          currentReceipt: timedOutReceipt,
          staleReasons: ["timed_out"],
        }}
      />,
    );

    let region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getByText("Checked in part")).toBeInTheDocument();
    expect(within(region).getByText("Ran out of time")).toBeInTheDocument();
    expect(within(region).queryByText(/code \d+$/)).not.toBeInTheDocument();
    expect(within(region).queryByText("Failed")).not.toBeInTheDocument();
    expect(within(region).queryByText("Passed")).not.toBeInTheDocument();

    const exitFailure = makeReceipt({
      executionState: "failed",
      exitCode: 7,
      freshness: "unknown",
      staleReasons: ["execution_not_successful"],
    });
    rerender(
      <DurableChatVerificationSummary
        verification={{
          status: "failed",
          receipts: [exitFailure],
          currentReceipt: exitFailure,
          staleReasons: ["execution_not_successful"],
        }}
      />,
    );
    region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getAllByText("Failed").length).toBeGreaterThan(0);
    expect(within(region).getByText("Failed, code 7")).toBeInTheDocument();
    expect(within(region).queryByText(/out of time/)).not.toBeInTheDocument();
  });

  it("shows attested, cancelled, and unknown evidence labels without passing", () => {
    const attestReceipt = makeReceipt({
      executionState: "unknown",
      evidenceKind: "user_attested",
      exitCode: null,
      terminationConfirmed: false,
      freshness: "unknown",
      staleReasons: ["user_attested"],
      parser: null,
    });
    const { rerender } = render(
      <DurableChatVerificationSummary
        verification={{
          status: "unverified",
          receipts: [attestReceipt],
          currentReceipt: attestReceipt,
          staleReasons: ["user_attested"],
        }}
      />,
    );
    let region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getByText("Not confirmed")).toBeInTheDocument();
    expect(within(region).getByText(/The result was recorded by you/)).toBeInTheDocument();
    expect(within(region).queryByText("Passed")).not.toBeInTheDocument();
    expect(within(region).queryByText("The check is out of date. Run it again.")).not.toBeInTheDocument();

    const cancelled = makeReceipt({
      executionState: "cancelled",
      evidenceKind: "cancelled",
      exitCode: null,
      cancelled: true,
      terminationConfirmed: true,
      freshness: "unknown",
      staleReasons: ["cancelled"],
      parser: null,
    });
    rerender(
      <DurableChatVerificationSummary
        verification={{
          status: "partial",
          receipts: [cancelled],
          currentReceipt: cancelled,
          staleReasons: ["cancelled"],
        }}
      />,
    );
    region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getByText(/It was cancelled/)).toBeInTheDocument();
    expect(within(region).getByText("Checked in part")).toBeInTheDocument();

    const unknown = makeReceipt({
      executionState: "unknown",
      evidenceKind: "unknown",
      exitCode: null,
      terminationConfirmed: false,
      freshness: "unknown",
      staleReasons: ["outcome_unknown"],
      parser: null,
    });
    rerender(
      <DurableChatVerificationSummary
        verification={{
          status: "unverified",
          receipts: [unknown],
          currentReceipt: unknown,
          staleReasons: ["outcome_unknown"],
        }}
      />,
    );
    region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getByText("Result unknown")).toBeInTheDocument();
    expect(within(region).getByText("Not confirmed")).toBeInTheDocument();
  });

  it("shows omitted/truncated markers and never passes truncated or low-confidence parser output", () => {
    const truncated = makeReceipt({
      stdoutTruncated: true,
      stderrTruncated: false,
      omittedOutput: true,
      stdoutHead: "head output",
      stdoutTail: "tail output",
      parser: makeParser({ passed: 2, failed: 0, confidence: "low", truncatedInput: true }),
    });
    render(
      <DurableChatVerificationSummary
        verification={makeVerification({
          status: "passed",
          receipts: [truncated],
          currentReceipt: truncated,
        })}
      />,
    );

    const region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getByText("Part of the output was cut off.")).toBeInTheDocument();
    expect(within(region).getByText(/these numbers may be incomplete/)).toBeInTheDocument();
    expect(within(region).getByText("2 passed")).not.toHaveClass("text-success");
    expect(within(region).queryByText("Passed")).not.toBeInTheDocument();
    expect(within(region).getByText("Not confirmed")).toBeInTheDocument();
    expect(within(region).getByText(/^Done/)).not.toHaveClass("text-success");
  });

  it("shows stale re-verification notice with reasons and completion blockers", () => {
    const stale = makeReceipt({
      freshness: "stale",
      staleReasons: ["workspace_changed_since_verification"],
    });
    render(
      <DurableChatVerificationSummary
        completion={makeCompletion({
          kind: "partially_verified",
          staleReasons: ["workspace_changed_since_verification"],
          blockers: ["stale_verification", "user_attested_evidence"],
        })}
        verification={{
          status: "stale",
          receipts: [stale],
          currentReceipt: stale,
          staleReasons: ["workspace_changed_since_verification"],
        }}
      />,
    );

    const region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getByText("Out of date")).toBeInTheDocument();
    expect(
      within(region).getByText("The check is out of date. Run it again."),
    ).toBeInTheDocument();
    expect(within(region).getByText("Files changed after the check")).toBeInTheDocument();
    expect(within(region).getByText("The check is out of date")).toBeInTheDocument();
    expect(within(region).getByText("The only proof is what you recorded")).toBeInTheDocument();
    expect(within(region).queryByText("Passed")).not.toBeInTheDocument();
  });

  it("shows unavailable and loading states without false verification", () => {
    const { rerender } = render(
      <DurableChatVerificationSummary timelineAvailable={false} isLoading={false} />,
    );
    let region = screen.getByRole("region", { name: "Checks" });
    expect(region).toHaveTextContent("The checks of this task could not be loaded.");
    expect(within(region).queryByText("Passed")).not.toBeInTheDocument();

    rerender(<DurableChatVerificationSummary timelineAvailable={false} isLoading={true} />);
    region = screen.getByRole("region", { name: "Checks" });
    expect(within(region).getByText("Loading the checks…")).toBeInTheDocument();
  });
});
