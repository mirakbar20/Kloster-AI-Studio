import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DurableVerificationSection } from "@/components/durable/durable-verification-section";
import { formatDateTime } from "@/i18n/format";
import type {
  CompletionAssessment,
  DurableRunTimeline,
  ParsedTestSummary,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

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
    startedAt: 1_700_000_000_000,
    finishedAt: 1_700_000_002_000,
    durationMs: 2_000,
    stdoutChars: 14,
    stderrChars: 0,
    stdoutTruncated: false,
    stderrTruncated: false,
    stdoutHead: "head output",
    stdoutTail: "tail output",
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

function makeParser(overrides: Partial<ParsedTestSummary> = {}): ParsedTestSummary {
  return {
    framework: "vitest",
    passed: 5,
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

function makeVerification(overrides: Partial<VerificationSummary> = {}): VerificationSummary {
  const receipts = overrides.receipts ?? [];
  const currentReceipt =
    overrides.currentReceipt !== undefined ? overrides.currentReceipt : (receipts[0] ?? null);

  return {
    status: receipts.length > 0 ? "passed" : "none",
    receipts,
    currentReceipt,
    staleReasons: [],
    ...overrides,
  };
}

function makeCompletion(overrides: Partial<CompletionAssessment> = {}): CompletionAssessment {
  return {
    kind: "unverified",
    reportedSummary: "Model reports the change is complete.",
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
    assessedAt: 1_700_000_003_000,
    runVersion: 7,
    checkpointSeq: 2,
    workspaceFingerprintAtAssessment: "fingerprint-at-assessment",
    fingerprintCoverage: "bounded",
    ...overrides,
  };
}

function currentGroup(): HTMLElement {
  return screen.getByRole("region", { name: "Latest check" });
}

function completionGroup(): HTMLElement {
  return screen.getByRole("group", { name: /^Task finished/ });
}

describe("DurableVerificationSection", () => {
  it("shows unverified completion with the model-reported summary clearly separated", () => {
    render(
      <DurableVerificationSection
        completion={makeCompletion({
          kind: "unverified",
          reportedSummary: "All tests pass and the task is done.",
        })}
        verification={makeVerification()}
      />,
    );

    const region = screen.getByRole("region", { name: "Checks" });
    const completion = within(region).getByRole("group", { name: "Task finished, not checked" });
    expect(within(completion).queryByText(/checks passed/)).not.toBeInTheDocument();
    expect(within(completion).getByText("What the model says it did")).toBeInTheDocument();
    expect(
      within(completion).getByText("All tests pass and the task is done."),
    ).toBeInTheDocument();
    expect(within(region).getByText("Not checked")).toBeInTheDocument();
    expect(within(currentGroup()).getByText("No check has been run yet.")).toBeInTheDocument();
  });

  it("labels execution-only and partial completion without claiming verification", () => {
    const { rerender } = render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "execution_confirmed" })}
        verification={makeVerification()}
      />,
    );

    expect(completionGroup()).toHaveTextContent("Task finished, not checked");
    expect(completionGroup()).toHaveTextContent("no test or build confirms the result");
    expect(completionGroup().querySelector(".text-success")).toBeNull();

    rerender(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "partially_verified" })}
        verification={makeVerification()}
      />,
    );

    expect(completionGroup()).toHaveTextContent("Task finished, checked in part");
    expect(completionGroup().querySelector(".text-success")).toBeNull();
  });

  it("shows verification confirmed with green styling only for a safe passed receipt", () => {
    const receipt = makeReceipt({
      parser: makeParser({ passed: 2, failed: 0 }),
    });
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "verification_confirmed" })}
        verification={makeVerification({
          status: "passed",
          receipts: [receipt],
          currentReceipt: receipt,
        })}
      />,
    );

    expect(completionGroup()).toHaveTextContent("Task finished, checks passed");
    expect(screen.getByText("Passed")).toHaveClass("text-success");
    const current = currentGroup();
    expect(within(current).getByText("Kloster saw the result")).toBeInTheDocument();
    expect(within(current).getByText("up to date")).toBeInTheDocument();
    expect(within(current).getByLabelText("Start of the output")).toHaveTextContent("head output");
    expect(within(current).getByText("2 passed").className).toContain("text-success");
  });

  it("never styles verification_confirmed as success without verification data", () => {
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "verification_confirmed" })}
        verification={null}
      />,
    );

    expect(screen.queryByText("Task finished, checks passed")).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Checks" }).querySelector(".text-success"),
    ).toBeNull();
  });

  it("never styles non-qualifying receipt kinds as green verification", () => {
    const receipt = makeReceipt({
      kind: "unknown",
      kindConfidence: "high",
      parser: makeParser({ passed: 2, failed: 0 }),
    });
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "verification_confirmed" })}
        verification={makeVerification({
          status: "passed",
          receipts: [receipt],
          currentReceipt: receipt,
        })}
      />,
    );

    expect(screen.queryByText("Task finished, checks passed")).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Checks" }).querySelector(".text-success"),
    ).toBeNull();
    const current = currentGroup();
    expect(within(current).getByText("2 passed").className).not.toContain("text-success");
  });

  it("distinguishes an unfamiliar output format from cut-off output", () => {
    const receipt = makeReceipt({
      parser: makeParser({ confidence: "low", passed: 5, failed: 0 }),
    });
    render(
      <DurableVerificationSection
        verification={makeVerification({
          status: "passed",
          receipts: [receipt],
          currentReceipt: receipt,
        })}
      />,
    );

    const current = currentGroup();
    expect(
      within(current).getByText(
        "The output format was not fully recognized, so these numbers may be incomplete.",
      ),
    ).toBeInTheDocument();
    expect(
      within(current).queryByText(
        "Part of the output was cut off, so these numbers may be incomplete.",
      ),
    ).not.toBeInTheDocument();
  });

  it("never styles zero-test parser evidence as green verification", () => {
    const receipt = makeReceipt({
      parser: makeParser({ passed: 0, failed: 0, ignored: 0, skipped: 0 }),
    });
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "verification_confirmed" })}
        verification={makeVerification({
          status: "passed",
          receipts: [receipt],
          currentReceipt: receipt,
        })}
      />,
    );

    expect(screen.queryByText("Task finished, checks passed")).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Checks" }).querySelector(".text-success"),
    ).toBeNull();
    const current = currentGroup();
    expect(within(current).getByText("0 passed").className).not.toContain("text-success");
    expect(screen.queryByText("Passed")).not.toBeInTheDocument();
  });

  it("warns on stale evidence and lists stale reasons", () => {
    const receipt = makeReceipt({
      freshness: "stale",
      staleReasons: ["Workspace changed after the command finished"],
      parser: makeParser({ passed: 5, failed: 0 }),
    });
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "partially_verified" })}
        verification={makeVerification({
          status: "stale",
          receipts: [receipt],
          currentReceipt: receipt,
          staleReasons: ["Fingerprint coverage is unavailable"],
        })}
      />,
    );

    const current = currentGroup();
    expect(current.querySelector(".text-success")).toBeNull();
    expect(screen.getByText("Out of date")).toBeInTheDocument();
    expect(within(current).getByText("out of date")).toBeInTheDocument();
    const reasons = within(current).getByRole("list", {
      name: "The check is out of date. Run it again.",
    });
    expect(reasons).toHaveTextContent("Workspace changed after the command finished");
    expect(reasons).toHaveTextContent("Fingerprint coverage is unavailable");
    expect(within(current).getByText("5 passed").className).not.toContain("text-success");
  });

  it("marks user-attested evidence neutrally and never shows a green pass", () => {
    const receipt = makeReceipt({
      executionState: "unknown",
      exitCode: null,
      terminationConfirmed: false,
      evidenceKind: "user_attested",
      parser: makeParser({ passed: 5, failed: 0 }),
    });
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "unverified" })}
        verification={makeVerification({
          status: "unverified",
          receipts: [receipt],
          currentReceipt: receipt,
        })}
      />,
    );

    const region = screen.getByRole("region", { name: "Checks" });
    expect(region.querySelector(".text-success")).toBeNull();
    const current = currentGroup();
    expect(within(current).getByText("The result was recorded by you")).toBeInTheDocument();
    expect(within(current).getByText("Result unknown")).toBeInTheDocument();
    expect(within(current).queryByText(/code \d/)).not.toBeInTheDocument();
    expect(
      within(current).getByText("It is not confirmed that the command stopped"),
    ).toBeInTheDocument();
    expect(within(current).getByText("5 passed").className).not.toContain("text-success");
  });

  it("shows test counts and says when they may be incomplete", () => {
    const receipt = makeReceipt({
      parser: makeParser({
        framework: "vitest",
        passed: 3,
        failed: 1,
        skipped: 2,
        failureNames: ["src/auth.test.ts > rejects expired token"],
        confidence: "low",
        truncatedInput: true,
      }),
    });
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "partially_verified" })}
        verification={makeVerification({
          status: "failed",
          receipts: [receipt],
          currentReceipt: receipt,
        })}
      />,
    );

    const current = currentGroup();
    const summary = within(current).getByRole("group", { name: "Test results" });
    expect(within(summary).getByText("3 passed").className).not.toContain("text-success");
    expect(within(summary).getByText("1 failed")).toBeInTheDocument();
    expect(within(summary).getByText("2 skipped")).toBeInTheDocument();
    expect(within(summary).getByText(/these numbers may be incomplete/)).toBeInTheDocument();
    expect(
      within(summary).getByText("src/auth.test.ts > rejects expired token"),
    ).toBeInTheDocument();
    expect(current.querySelector(".text-success")).toBeNull();
  });

  it("shows the start and end of the output and warns when part of it was cut", () => {
    const receipt = makeReceipt({
      stdoutHead: "first stdout lines",
      stdoutTail: "last stdout lines",
      stderrHead: "first stderr lines",
      stderrTail: "last stderr lines",
      stdoutTruncated: true,
      stderrTruncated: false,
      omittedOutput: true,
    });
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "unverified" })}
        verification={makeVerification({
          status: "unverified",
          receipts: [receipt],
          currentReceipt: receipt,
        })}
      />,
    );

    const current = currentGroup();
    expect(within(current).getByLabelText("Start of the output")).toHaveTextContent(
      "first stdout lines",
    );
    expect(within(current).getByLabelText("End of the output")).toHaveTextContent(
      "last stdout lines",
    );
    expect(within(current).getByLabelText("Start of the errors")).toHaveTextContent(
      "first stderr lines",
    );
    expect(within(current).getByLabelText("End of the errors")).toHaveTextContent(
      "last stderr lines",
    );
    expect(within(current).getByText("Part of the output was cut off.")).toBeInTheDocument();

    const historyList = screen.getByRole("list", { name: "All checks" });
    expect(within(historyList).queryByText(/first stdout lines/)).not.toBeInTheDocument();
    expect(within(historyList).queryByText(/last stderr lines/)).not.toBeInTheDocument();
  });

  const unsafeReceiptCases: Array<{
    label: string;
    status: VerificationSummary["status"];
    receipt: Partial<VerificationReceipt>;
    expectedText: string;
  }> = [
    {
      label: "failed exit",
      status: "failed",
      receipt: { executionState: "failed", exitCode: 1 },
      expectedText: "Failed, code 1",
    },
    {
      label: "timed out",
      status: "failed",
      receipt: {
        executionState: "timed_out",
        exitCode: null,
        timedOut: true,
        terminationConfirmed: false,
        evidenceKind: "timed_out",
      },
      expectedText: "It ran out of time",
    },
    {
      label: "cancelled",
      status: "unverified",
      receipt: {
        executionState: "cancelled",
        exitCode: null,
        cancelled: true,
        evidenceKind: "cancelled",
      },
      expectedText: "Cancelled",
    },
    {
      label: "unknown",
      status: "unverified",
      receipt: {
        executionState: "unknown",
        exitCode: null,
        terminationConfirmed: false,
        evidenceKind: "unknown",
      },
      expectedText: "Result unknown",
    },
  ];

  it.each(unsafeReceiptCases)(
    "never shows a green badge for $label evidence",
    ({ status, receipt: receiptOverrides, expectedText }) => {
      const receipt = makeReceipt(receiptOverrides);
      render(
        <DurableVerificationSection
          completion={makeCompletion({ kind: "unverified" })}
          verification={makeVerification({
            status,
            receipts: [receipt],
            currentReceipt: receipt,
          })}
        />,
      );

      const region = screen.getByRole("region", { name: "Checks" });
      expect(region.querySelector(".text-success")).toBeNull();
      const current = currentGroup();
      expect(within(current).getAllByText(expectedText).length).toBeGreaterThan(0);
    },
  );

  it("lists earlier checks latest first and without their output", async () => {
    const user = userEvent.setup();
    const receipts = Array.from({ length: 25 }, (_, index) =>
      makeReceipt({
        commandId: `cmd-${index}`,
        executionAttemptId: `attempt-${index}`,
        checkpointSeq: index,
        modelTurnIndex: index,
        commandDisplay: `pnpm test ${index}`,
        startedAt: 1_700_000_000_000 + index * 2_000,
        finishedAt: 1_700_000_001_000 + index * 2_000,
        durationMs: 1_000,
        stdoutHead: `secret-output-${index}`,
        stdoutTail: "",
      }),
    );
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "execution_confirmed" })}
        verification={makeVerification({
          status: "passed",
          receipts,
          currentReceipt: receipts[24],
        })}
      />,
    );

    const details = screen.getByText(/^All checks/).closest("details");
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute("open");

    await user.click(screen.getByText(/^All checks/));

    expect(details).toHaveAttribute("open");
    expect(screen.getByText("The latest 20 of 25 are shown.")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "All checks" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(20);
    expect(items[0]).toHaveTextContent("pnpm test 24");
    expect(items[0]).toHaveTextContent(formatDateTime(1_700_000_001_000 + 24 * 2_000));
    expect(items[19]).toHaveTextContent("pnpm test 5");
    expect(within(list).queryByText("pnpm test 4")).not.toBeInTheDocument();
    expect(within(list).queryByText(/secret-output-/)).not.toBeInTheDocument();
  });

  it("says plainly when nothing was checked", () => {
    render(<DurableVerificationSection completion={null} verification={null} />);

    expect(screen.getByText("Not checked")).toBeInTheDocument();
    expect(within(currentGroup()).getByText("No check has been run yet.")).toBeInTheDocument();
    expect(screen.queryByText(/^Task finished/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^All checks/)).not.toBeInTheDocument();
  });

  it("accepts a run timeline prop as the source of completion and verification", () => {
    const receipt = makeReceipt({ commandDisplay: "pnpm test --timeline <redacted>" });
    const timeline = {
      completion: makeCompletion({ kind: "partially_verified" }),
      verification: makeVerification({
        status: "stale",
        receipts: [receipt],
        currentReceipt: receipt,
        staleReasons: ["Workspace changed"],
      }),
    } as DurableRunTimeline;

    render(<DurableVerificationSection timeline={timeline} />);

    expect(
      within(completionGroup()).getByText("Task finished, checked in part"),
    ).toBeInTheDocument();
    const current = currentGroup();
    expect(within(current).getByText("pnpm test --timeline <redacted>")).toBeInTheDocument();
    expect(within(current).getByText("Workspace changed")).toBeInTheDocument();
  });

  it("reloads diagnostics from updated props", () => {
    const initial = render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "unverified", reportedSummary: "Initial summary." })}
        verification={makeVerification()}
      />,
    );

    expect(within(completionGroup()).getByText("Task finished, not checked")).toBeInTheDocument();
    expect(within(completionGroup()).getByText("Initial summary.")).toBeInTheDocument();

    const receipt = makeReceipt({
      commandDisplay: "pnpm test --filter <redacted-later>",
      freshness: "stale",
      staleReasons: ["Workspace changed later"],
    });
    initial.rerender(
      <DurableVerificationSection
        completion={makeCompletion({
          kind: "partially_verified",
          reportedSummary: "Updated summary.",
        })}
        verification={makeVerification({
          status: "stale",
          receipts: [receipt],
          currentReceipt: receipt,
          staleReasons: ["Workspace changed later"],
        })}
      />,
    );

    expect(
      within(completionGroup()).getByText("Task finished, checked in part"),
    ).toBeInTheDocument();
    expect(within(completionGroup()).getByText("Updated summary.")).toBeInTheDocument();
    expect(
      within(currentGroup()).getByText("pnpm test --filter <redacted-later>"),
    ).toBeInTheDocument();
    expect(within(currentGroup()).getByText("Workspace changed later")).toBeInTheDocument();
  });

  it("shows what is missing, what really happened, and a link to the commands", () => {
    const receipt = makeReceipt();
    render(
      <DurableVerificationSection
        completion={makeCompletion({
          kind: "partially_verified",
          reportedSummary: "Implemented and checks mostly passed.",
          blockers: ["failed_commands", "unknown_commands"],
          staleReasons: ["Workspace changed after verification"],
          executionSummary: {
            succeededOperations: 2,
            failedOperations: 0,
            rejectedOperations: 0,
            unknownOperations: 0,
            succeededCommands: 1,
            failedCommands: 1,
            rejectedCommands: 0,
            timedOutCommands: 0,
            cancelledCommands: 0,
            unknownCommands: 0,
            attestedCommands: 0,
          },
        })}
        verification={makeVerification({ receipts: [receipt], currentReceipt: receipt })}
      />,
    );

    const completion = completionGroup();
    const blockers = within(completion).getByRole("list", { name: "What is still missing" });
    expect(blockers).toHaveTextContent("A command failed");
    expect(blockers).toHaveTextContent("The result of a command is unknown");
    expect(
      within(completion).getByText("2 file changes written, 1 command finished, 1 command failed."),
    ).toBeInTheDocument();
    expect(within(completion).getByText("What the model says it did")).toBeInTheDocument();

    const link = screen.getByRole("link", { name: "Go to the commands" });
    expect(link).toHaveAttribute("href", "#durable-commands");
    expect(screen.queryByText("Loading the checks…")).not.toBeInTheDocument();
  });

  it("shows loading and error states without claiming verification", () => {
    const { rerender } = render(
      <DurableVerificationSection completion={null} verification={null} isLoading />,
    );

    expect(screen.getByText("Loading the checks…")).toBeInTheDocument();
    expect(screen.queryByText(/checks passed/)).not.toBeInTheDocument();

    rerender(
      <DurableVerificationSection
        completion={null}
        verification={null}
        isLoading={false}
        errorMessage="Could not load verification summary."
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Could not load verification summary.");
    expect(screen.getByText("Not checked")).toBeInTheDocument();
  });

  it("shows a formatting command kind neutrally rather than as verification passed", () => {
    const receipt = makeReceipt({
      kind: "format",
      kindConfidence: "low",
      parser: makeParser({ passed: 0, failed: 0, confidence: "high" }),
    });
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "unverified" })}
        verification={makeVerification({
          status: "unverified",
          receipts: [receipt],
          currentReceipt: receipt,
        })}
      />,
    );

    const current = currentGroup();
    expect(within(current).getByText(/^formatting,/)).toBeInTheDocument();
    expect(screen.getByText("Not confirmed")).toBeInTheDocument();
    expect(current.querySelector(".text-success")).toBeNull();
  });

  it("shows sanitized commandDisplay in both current receipt and history", async () => {
    const user = userEvent.setup();
    const receipt = makeReceipt({
      commandDisplay: "pnpm test --token <redacted>",
    });
    render(
      <DurableVerificationSection
        completion={makeCompletion({ kind: "verification_confirmed" })}
        verification={makeVerification({
          status: "passed",
          receipts: [receipt],
          currentReceipt: receipt,
        })}
      />,
    );

    expect(within(currentGroup()).getByText("pnpm test --token <redacted>")).toBeInTheDocument();
    await user.click(screen.getByText(/^All checks/));
    const list = screen.getByRole("list", { name: "All checks" });
    expect(within(list).getByText("pnpm test --token <redacted>")).toBeInTheDocument();
  });
});
