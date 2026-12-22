import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  BASE_TIME,
  CHAT_ID,
  DurableMockBackend,
  createGate,
  makeCommand,
  makeOperation,
  makeRun,
  makeUserMessage,
  openDurableWorkflow,
} from "./fixtures/durable-workflow";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const COMMAND_DISCLOSURE =
  "Commands run with the project directory and a sanitized environment. They are not sandboxed and may access files and network beyond the project. Approval opens a system confirmation and does not mean the command has run. No command is executed until you approve and execute it.";

const UNKNOWN_COMMAND_WARNING =
  "Outcome unknown — the process may have run; exit status is not known. Approval/acknowledgment does not prove success or failure and the command will not be retried automatically.";

function formatViolations(
  violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"],
): string {
  return violations
    .map(
      (violation) =>
        `${violation.id} (${violation.impact ?? "unknown"}): ${violation.help}\n${violation.nodes
          .map((node) => `  ${node.target.join(" ")}`)
          .join("\n")}`,
    )
    .join("\n\n");
}

async function expectNoWcagViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  expect(formatViolations(results.violations)).toBe("");
}

function fileOperationsRegion(page: Page) {
  return page.getByRole("region", { name: "File operations" });
}

function commandsRegion(page: Page) {
  return page.getByRole("region", { name: "Commands" });
}

function resumeRegion(page: Page) {
  return page.getByRole("region", { name: "Resume" });
}

function runControlsRegion(page: Page) {
  return page.getByRole("region", { name: "Run controls" });
}

const EXIT_CODE_LINE = /^exit -?\d+$/;

async function openChatFromSidebar(page: Page) {
  const sidebar = page.getByRole("complementary", { name: "Primary navigation" });
  await sidebar.getByRole("button", { name: "Durable agent chat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Durable agent chat", level: 1 })).toBeVisible();
}

test("file proposal approval and execution keep approval distinct from the applied result", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 4 })],
    operations: [makeOperation({ runVersion: 4 })],
    operationExtras: {
      "op-1": {
        baseContent: "const before = true;\n",
        proposedContent: "const after = true;\n",
      },
    },
  });

  await openDurableWorkflow(page, backend);

  const operations = fileOperationsRegion(page);
  await expect(operations).toBeVisible();
  await expect(operations.getByRole("group", { name: /Diff preview:/ })).toContainText(
    "const before = true;",
  );
  await expect(operations.getByRole("group", { name: /Diff preview:/ })).toContainText(
    "const after = true;",
  );
  await expect(operations.getByText("pending", { exact: true }).first()).toBeVisible();
  await expect(operations.getByText("not_started", { exact: true }).first()).toBeVisible();
  await expect(operations.getByRole("button", { name: "Reject", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Resume" })).toHaveCount(0);

  await operations.getByRole("button", { name: "Approve", exact: true }).click();

  await expect(
    operations.getByText(
      "Approved. The file has not been changed yet — execute the operation to apply it.",
    ),
  ).toBeVisible();
  await expect(operations.getByText("Operation applied.")).toHaveCount(0);
  await expect(operations.getByText("succeeded", { exact: true })).toHaveCount(0);
  await expect(operations.getByText("approved", { exact: true }).first()).toBeVisible();
  await expect(operations.getByText("not_started", { exact: true }).first()).toBeVisible();
  await expect(operations.getByRole("button", { name: "Execute", exact: true })).toBeVisible();
  expect(backend.callsFor("approve_durable_operation")).toHaveLength(1);
  expect(backend.callsFor("approve_durable_operation")[0]?.args).toMatchObject({
    operationId: "op-1",
    expectedRunVersion: 4,
  });
  expect(backend.callsFor("execute_durable_operation")).toHaveLength(0);

  await operations.getByRole("button", { name: "Execute", exact: true }).click();

  await expect(operations.getByText("Operation applied.")).toBeVisible();
  await expect(operations.getByText("succeeded", { exact: true }).first()).toBeVisible();
  await expect(operations.getByLabel("Operation result")).toContainText('"applied": true');
  await expect(operations.getByLabel("Operation result")).toContainText(
    '"relativePath": "src/main.ts"',
  );
  expect(backend.callsFor("execute_durable_operation")).toHaveLength(1);
  expect(backend.callsFor("execute_durable_operation")[0]?.args).toMatchObject({
    operationId: "op-1",
    expectedRunVersion: 4,
  });
});

test("unknown file operation reconciles explicitly and unblocks resume", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 6 })],
    operations: [
      makeOperation({
        decisionState: "approved",
        executionState: "unknown",
        errorCode: "operation_outcome_unknown",
        errorMessage: "App interrupted while applying the change.",
        runVersion: 6,
      }),
    ],
  });

  await openDurableWorkflow(page, backend);

  const operations = fileOperationsRegion(page);
  await expect(operations).toBeVisible();
  const resume = resumeRegion(page);
  await expect(
    resume.getByText("1 file operation with unknown outcome (reconcile required)"),
  ).toBeVisible();
  await expect(resume.getByRole("button", { name: "Resume agent" })).toBeDisabled();
  await expect(operations.getByText("unknown", { exact: true }).first()).toBeVisible();
  await expect(operations.getByText("succeeded", { exact: true })).toHaveCount(0);

  await operations.getByRole("button", { name: "Reconcile unknown", exact: true }).click();

  await expect(operations.getByText("Operation applied.")).toBeVisible();
  await expect(operations.getByText("succeeded", { exact: true }).first()).toBeVisible();
  await expect(
    resume.getByText("All operations and commands are resolved."),
  ).toBeVisible();
  await expect(resume.getByRole("button", { name: "Resume agent" })).toBeEnabled();
  expect(backend.callsFor("reconcile_unknown_file_operation")).toHaveLength(1);
  expect(backend.callsFor("reconcile_unknown_file_operation")[0]?.args).toMatchObject({
    operationId: "op-1",
    expectedRunVersion: 6,
  });
});

test("command approval and execution show explicit success state and output", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 7 })],
    commands: [
      makeCommand({
        arguments: ["test", "--filter", "my app"],
        runVersion: 7,
      }),
    ],
  });

  await openDurableWorkflow(page, backend);

  const commands = commandsRegion(page);
  await expect(commands).toBeVisible();
  await expect(commands.getByText(COMMAND_DISCLOSURE)).toBeVisible();
  await expect(page.getByText("Waiting for approval")).toBeVisible();
  await expect(commands.getByText('pnpm test --filter "my app"').first()).toBeVisible();
  await expect(commands.getByText("pending", { exact: true }).first()).toBeVisible();
  await expect(commands.getByRole("button", { name: "Execute", exact: true })).toHaveCount(0);

  await commands.getByRole("button", { name: "Approve", exact: true }).click();

  await expect(commands.getByText("Approved. The command has not been executed.")).toBeVisible();
  await expect(commands.getByRole("status")).toHaveText("Approved. The command has not been executed.");
  await expect(commands.getByText("Command completed.", { exact: true })).toHaveCount(0);
  await expect(commands.getByText("succeeded", { exact: true })).toHaveCount(0);
  await expect(commands.getByText(EXIT_CODE_LINE)).toHaveCount(0);
  await expect(commands.getByText("approved", { exact: true }).first()).toBeVisible();
  await expect(commands.getByText("not_started", { exact: true }).first()).toBeVisible();
  await expect(commands.getByRole("button", { name: "Execute", exact: true })).toBeVisible();
  expect(backend.callsFor("approve_durable_command")).toHaveLength(1);
  expect(backend.callsFor("approve_durable_command")[0]?.args).toMatchObject({
    commandId: "cmd-1",
    expectedRunVersion: 7,
  });
  expect(backend.callsFor("execute_durable_command")).toHaveLength(0);

  await commands.getByRole("button", { name: "Execute", exact: true }).click();

  await expect(commands.getByRole("status")).toHaveText("Command completed.");
  await expect(commands.getByText("succeeded", { exact: true }).first()).toBeVisible();
  await expect(commands.getByText("exit 0", { exact: true })).toBeVisible();
  await expect(commands.getByLabel("Command stdout")).toContainText("all checks passed");
  await expect(commands.getByLabel("Command result")).toContainText('"exitCode": 0');
  expect(backend.callsFor("execute_durable_command")).toHaveLength(1);
  expect(backend.callsFor("execute_durable_command")[0]?.args).toMatchObject({
    commandId: "cmd-1",
    expectedRunVersion: 7,
  });
});

test("command rejection prevents execution", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 7 })],
    commands: [makeCommand({ runVersion: 7 })],
  });

  await openDurableWorkflow(page, backend);

  const commands = commandsRegion(page);
  await expect(commands).toBeVisible();
  await commands.getByRole("button", { name: "Reject", exact: true }).click();

  await expect(commands.getByRole("status")).toHaveText(
    "Rejected. The command will not be executed.",
  );
  await expect(
    commands.getByText("Rejected — the command will not be executed."),
  ).toBeVisible();
  await expect(commands.getByText("rejected", { exact: true }).first()).toBeVisible();
  await expect(commands.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);
  await expect(commands.getByRole("button", { name: "Execute", exact: true })).toHaveCount(0);
  expect(backend.callsFor("reject_durable_command")).toHaveLength(1);
  expect(backend.callsFor("reject_durable_command")[0]?.args).toMatchObject({
    commandId: "cmd-1",
    expectedRunVersion: 7,
  });
  expect(backend.callsFor("approve_durable_command")).toHaveLength(0);
  expect(backend.callsFor("execute_durable_command")).toHaveLength(0);
});

test("cancelling a running command requests cancellation and settles to cancelled", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 9 })],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "running",
        executionAttemptId: "attempt-1",
        claimedAt: BASE_TIME,
        startedAt: BASE_TIME,
        runVersion: 9,
      }),
    ],
  });

  await openDurableWorkflow(page, backend);

  const commands = commandsRegion(page);
  await expect(commands).toBeVisible();
  await expect(commands.getByText("running", { exact: true }).first()).toBeVisible();
  const cancelButton = commands.getByRole("button", { name: "Cancel execution", exact: true });
  await expect(cancelButton).toBeVisible();

  await cancelButton.click();

  await expect(commands.getByRole("status")).toHaveText(
    "Cancellation requested. The command is still running.",
  );
  await expect(commands.getByText("cancelled", { exact: true }).first()).toBeVisible();
  await expect(commands.getByRole("alert")).toHaveCount(0);
  await expect(commands.getByText("succeeded", { exact: true })).toHaveCount(0);
  await expect(commands.getByText(EXIT_CODE_LINE)).toHaveCount(0);
  await expect(
    commands.getByRole("button", { name: "Cancel execution", exact: true }),
  ).toHaveCount(0);
  expect(backend.callsFor("cancel_durable_command")).toHaveLength(1);
  expect(backend.callsFor("cancel_durable_command")[0]?.args).toMatchObject({
    commandId: "cmd-1",
    expectedRunVersion: 9,
  });
});

test("timeout execution presents timed_out state without success", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 5 })],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "not_started",
        timeoutSeconds: 120,
        runVersion: 5,
      }),
    ],
    commandExecuteOutcome: "timed_out",
  });

  await openDurableWorkflow(page, backend);

  const commands = commandsRegion(page);
  await expect(commands).toBeVisible();
  await expect(commands.getByText(/timeout 120s/)).toBeVisible();
  await commands.getByRole("button", { name: "Execute", exact: true }).click();

  await expect(commands.getByRole("alert")).toContainText("timed out after 120s.");
  await expect(commands.getByRole("alert")).toContainText("command_timed_out");
  await expect(commands.getByText("timed_out", { exact: true }).first()).toBeVisible();
  await expect(commands.getByRole("status")).toHaveCount(0);
  await expect(commands.getByText("Command completed.", { exact: true })).toHaveCount(0);
  await expect(commands.getByText("succeeded", { exact: true })).toHaveCount(0);
  await expect(commands.getByText(EXIT_CODE_LINE)).toHaveCount(0);
  await expect(commands.getByLabel("Command stdout")).toContainText(
    "partial output before timeout",
  );
  await expect(commands.getByLabel("Command result")).toContainText('"timedOut": true');
  expect(backend.callsFor("execute_durable_command")).toHaveLength(1);
});

test("unknown outcome requires acknowledgment before verification", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 9 })],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "unknown",
        unknownReason: "Process exit was not observed.",
        acknowledgedAt: null,
        verificationState: "required",
        verificationOutcome: null,
        errorCode: "command_outcome_unknown",
        errorMessage: "Process exit was not observed.",
        runVersion: 9,
      }),
    ],
  });

  await openDurableWorkflow(page, backend);

  const commands = commandsRegion(page);
  await expect(commands).toBeVisible();
  await expect(commands.getByText(UNKNOWN_COMMAND_WARNING)).toBeVisible();
  await expect(commands.getByText("Verification state: required")).toBeVisible();
  await expect(commands.getByRole("combobox", { name: "Verification outcome" })).toHaveCount(0);
  await expect(
    commands.getByRole("button", { name: "Acknowledge unknown outcome", exact: true }),
  ).toBeVisible();

  await commands
    .getByRole("button", { name: "Acknowledge unknown outcome", exact: true })
    .click();

  await expect(commands.getByRole("combobox", { name: "Verification outcome" })).toBeVisible();
  await expect(commands.getByRole("button", { name: "Record verification" })).toBeDisabled();
  await expect(commands.getByText(UNKNOWN_COMMAND_WARNING)).toBeVisible();
  await expect(commands.getByText("Verification state: required")).toBeVisible();
  await expect(commands.getByText("unknown", { exact: true }).first()).toBeVisible();
  await expect(commands.getByText("succeeded", { exact: true })).toHaveCount(0);
  await expect(commands.getByText(EXIT_CODE_LINE)).toHaveCount(0);
  expect(backend.callsFor("acknowledge_durable_command_unknown")).toHaveLength(1);
  expect(backend.callsFor("acknowledge_durable_command_unknown")[0]?.args).toMatchObject({
    commandId: "cmd-1",
    expectedRunVersion: 9,
  });
  expect(backend.callsFor("verify_durable_command_unknown")).toHaveLength(0);
});

test("fresh verification fingerprint and explicit attestation resolve the unknown outcome without claiming an observed exit code", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 9 })],
    operations: [
      makeOperation({
        decisionState: "approved",
        executionState: "succeeded",
        runVersion: 9,
      }),
    ],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "unknown",
        unknownReason: "Process exit was not observed.",
        acknowledgedAt: BASE_TIME + 500,
        verificationState: "required",
        verificationOutcome: null,
        preExecutionFingerprint: "fingerprint-before",
        errorCode: "command_outcome_unknown",
        errorMessage: "Process exit was not observed.",
        runVersion: 9,
      }),
    ],
    verificationFingerprint: "fingerprint-fresh-after",
  });

  await openDurableWorkflow(page, backend);

  const commands = commandsRegion(page);
  await expect(commands).toBeVisible();
  const outcomeSelect = commands.getByRole("combobox", { name: "Verification outcome" });
  await expect(outcomeSelect).toBeVisible();
  await expect(resumeRegion(page).getByRole("button", { name: "Resume agent" })).toBeDisabled();
  await expect(
    resumeRegion(page).getByText("1 unknown command outcome awaiting verification"),
  ).toBeVisible();

  await outcomeSelect.selectOption("completed");
  await commands
    .getByRole("textbox", { name: "Verification note" })
    .fill("I ran the suite manually and watched it pass.");
  await commands.getByRole("button", { name: "Record verification" }).click();

  await expect(commands.getByText("Recorded verification")).toBeVisible();
  await expect(commands.getByText("Outcome: completed")).toBeVisible();
  await expect(commands.getByText("Pre-execution fingerprint", { exact: true })).toBeVisible();
  await expect(commands.getByText("fingerprint-before", { exact: true })).toBeVisible();
  await expect(commands.getByText("Verification fingerprint", { exact: true })).toBeVisible();
  await expect(commands.getByText("fingerprint-fresh-after", { exact: true })).toBeVisible();
  await expect(
    commands.getByText("Note: I ran the suite manually and watched it pass.", { exact: true }),
  ).toBeVisible();
  await expect(commands.getByText(/Verified at /)).toBeVisible();
  await expect(commands.getByRole("alert").filter({ hasText: /attestation/i })).toBeVisible();
  await expect(commands.getByLabel("Command result")).toContainText('"userAttested": true');
  await expect(commands.getByLabel("Command result")).toContainText('"observedExitCode": null');
  await expect(commands.getByText("unknown", { exact: true }).first()).toBeVisible();
  await expect(commands.getByText("succeeded", { exact: true })).toHaveCount(0);
  await expect(commands.getByText(EXIT_CODE_LINE)).toHaveCount(0);
  await expect(commands.getByRole("status")).toHaveCount(0);
  await expect(commands.getByText("Command completed.", { exact: true })).toHaveCount(0);
  await expect(resumeRegion(page).getByRole("button", { name: "Resume agent" })).toBeEnabled();
  expect(backend.callsFor("verify_durable_command_unknown")).toHaveLength(1);
  expect(backend.callsFor("verify_durable_command_unknown")[0]?.args).toMatchObject({
    commandId: "cmd-1",
    expectedRunVersion: 9,
    outcome: "completed",
    note: "I ran the suite manually and watched it pass.",
  });
});

test("partial command verification stays blocked and does not fabricate success", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 9 })],
    operations: [
      makeOperation({
        decisionState: "approved",
        executionState: "succeeded",
        runVersion: 9,
      }),
    ],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "unknown",
        unknownReason: "Process exit was not observed.",
        acknowledgedAt: BASE_TIME + 500,
        verificationState: "required",
        verificationOutcome: null,
        preExecutionFingerprint: "fingerprint-before",
        errorCode: "command_outcome_unknown",
        errorMessage: "Process exit was not observed.",
        runVersion: 9,
      }),
    ],
  });

  await openDurableWorkflow(page, backend);

  const commands = commandsRegion(page);
  await commands.getByRole("combobox", { name: "Verification outcome" }).selectOption("partial");
  await commands
    .getByRole("textbox", { name: "Verification note" })
    .fill("Only one test subset appears to have run.");
  await commands.getByRole("button", { name: "Record verification" }).click();

  await expect(commands.getByText("Verification still required")).toBeVisible();
  await expect(commands.getByText("Run remains blocked")).toBeVisible();
  await expect(commands.getByText("Outcome: partial")).toBeVisible();
  await expect(commands.getByText("Recorded verification")).toHaveCount(0);
  await expect(commands.getByText("User-attested — no observed exit code")).toHaveCount(0);
  await expect(commands.getByText("Verification state: required")).toBeVisible();
  await expect(commands.getByText("unknown", { exact: true }).first()).toBeVisible();
  await expect(commands.getByText("succeeded", { exact: true })).toHaveCount(0);
  await expect(commands.getByLabel("Command result")).toHaveCount(0);
  const resume = resumeRegion(page);
  await expect(
    resume.getByText("1 command verification marked partial or unresolved"),
  ).toBeVisible();
  await expect(resume.getByRole("button", { name: "Resume agent" })).toBeDisabled();
  expect(backend.callsFor("verify_durable_command_unknown")).toHaveLength(1);
  expect(backend.callsFor("verify_durable_command_unknown")[0]?.args).toMatchObject({
    commandId: "cmd-1",
    expectedRunVersion: 9,
    outcome: "partial",
  });
});

test("acknowledgment alone leaves resume blocked with a blocker reason", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 11 })],
    operations: [
      makeOperation({
        decisionState: "approved",
        executionState: "succeeded",
        runVersion: 11,
      }),
    ],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "unknown",
        unknownReason: "Process exit was not observed.",
        acknowledgedAt: BASE_TIME + 500,
        verificationState: "required",
        verificationOutcome: null,
        preExecutionFingerprint: "fingerprint-before",
        errorCode: "command_outcome_unknown",
        errorMessage: "Process exit was not observed.",
        runVersion: 11,
      }),
    ],
  });

  await openDurableWorkflow(page, backend);

  const resume = resumeRegion(page);
  await expect(resume).toBeVisible();
  await expect(
    resume.getByText("1 unknown command outcome awaiting verification"),
  ).toBeVisible();
  await expect(resume.getByText("Resolve the remaining items before resuming.")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Resume agent" })).toBeDisabled();
  await expect(resume.getByText("All operations and commands are resolved.")).toHaveCount(0);
  expect(backend.callsFor("resume_agent_run")).toHaveLength(0);
});

test("resolved operations resume explicitly and refresh completed state and chat message", async ({
  page,
}) => {
  const summary = "Resumed run finished: changes applied and tests passed.";
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 11 })],
    operations: [
      makeOperation({
        decisionState: "approved",
        executionState: "succeeded",
        runVersion: 11,
      }),
    ],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "succeeded",
        exitCode: 0,
        stdout: "all checks passed",
        runVersion: 11,
      }),
    ],
    messages: [makeUserMessage()],
    resumeSummary: summary,
  });

  await openDurableWorkflow(page, backend);
  await openChatFromSidebar(page);

  const resume = resumeRegion(page);
  await expect(resume).toBeVisible();
  await expect(resume.getByText("All operations and commands are resolved.")).toBeVisible();
  const resumeButton = resume.getByRole("button", { name: "Resume agent" });
  await expect(resumeButton).toBeEnabled();

  await resumeButton.click();

  await expect(page.getByText("Run completed.")).toBeVisible();
  await expect(page.getByRole("article").filter({ hasText: summary })).toBeVisible();
  await expect(page.getByText("Resume result")).toBeVisible();
  await expect(page.getByText("completed", { exact: true }).first()).toBeVisible();
  expect(backend.callsFor("resume_agent_run")).toHaveLength(1);
  expect(backend.callsFor("resume_agent_run")[0]?.args).toMatchObject({
    runId: "run-1",
    expectedRunVersion: 11,
  });
  expect(backend.callsFor("refresh_durable_run_context")).toHaveLength(0);
  expect(backend.callsFor("get_durable_run_messages")).toHaveLength(1);
  expect(backend.callsFor("stream_durable_completion")).toHaveLength(1);
  expect(backend.callsFor("commit_model_response")).toHaveLength(1);
  const commitInput = backend.callsFor("commit_model_response")[0]?.args.input as Record<
    string,
    unknown
  >;
  expect(commitInput).toMatchObject({
    responseOutcome: "json_finish_action",
    jsonAction: { action: "finish", summary },
  });
  expect(backend.callsFor("append_message")).toHaveLength(1);
  expect(backend.callsFor("append_message")[0]?.args).toMatchObject({
    chatId: CHAT_ID,
    role: "assistant",
    content: summary,
    status: "complete",
  });
  await expect(page.getByRole("article").filter({ hasText: summary })).toHaveCount(1);
});

test("interrupted run resumes explicitly with the current run version", async ({ page }) => {
  const summary = "Interrupted run resumed and completed.";
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "interrupted", runVersion: 12 })],
    messages: [makeUserMessage()],
    resumeSummary: summary,
  });

  await openDurableWorkflow(page, backend);
  await openChatFromSidebar(page);

  const resume = resumeRegion(page);
  await expect(resume).toBeVisible();
  await expect(resume.getByText("All operations and commands are resolved.")).toBeVisible();
  await resume.getByRole("button", { name: "Resume agent" }).click();

  await expect(page.getByText("Run completed.")).toBeVisible();
  await expect(page.getByRole("article").filter({ hasText: summary })).toBeVisible();
  expect(backend.callsFor("refresh_durable_run_context")).toHaveLength(0);
  expect(backend.callsFor("resume_agent_run")[0]?.args).toMatchObject({
    runId: "run-1",
    expectedRunVersion: 12,
  });
});

test("reload during execution keeps native running state and reload during paused state restores blockers", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "executing_tools", runVersion: 6 })],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "running",
        executionAttemptId: "attempt-1",
        claimedAt: BASE_TIME,
        startedAt: BASE_TIME,
        runVersion: 6,
      }),
    ],
    messages: [makeUserMessage()],
  });

  await openDurableWorkflow(page, backend);

  const commands = commandsRegion(page);
  await expect(commands).toBeVisible();
  await expect(commands.getByText("running", { exact: true }).first()).toBeVisible();
  await expect(
    commands.getByRole("button", { name: "Cancel execution", exact: true }),
  ).toBeVisible();
  await expect(resumeRegion(page)).toHaveCount(0);

  const commandListCallsBeforeReload = backend.callsFor("list_durable_commands").length;
  await page.reload();

  await expect(commandsRegion(page)).toBeVisible();
  await expect(
    commandsRegion(page).getByText("running", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    commandsRegion(page).getByRole("button", { name: "Cancel execution", exact: true }),
  ).toBeVisible();
  expect(backend.callsFor("list_durable_commands").length).toBeGreaterThan(
    commandListCallsBeforeReload,
  );

  backend.patchRun("run-1", { status: "awaiting_operation_results" });
  backend.patchCommand("cmd-1", {
    decisionState: "pending",
    executionState: "not_started",
    executionAttemptId: null,
    claimedAt: null,
    startedAt: null,
    cancelRequestedAt: null,
  });
  backend.operations.push(
    makeOperation({
      id: "op-1",
      decisionState: "pending",
      executionState: "not_started",
      runVersion: 6,
    }),
  );
  await page.reload();

  await expect(page.getByText("Paused — awaiting operation results")).toBeVisible();
  await expect(
    fileOperationsRegion(page).getByRole("button", { name: "Approve", exact: true }),
  ).toBeVisible();
  await expect(
    commandsRegion(page).getByRole("button", { name: "Approve", exact: true }),
  ).toBeVisible();
  const resume = resumeRegion(page);
  await expect(resume.getByText("1 file operation awaiting approval")).toBeVisible();
  await expect(resume.getByText("1 command awaiting approval")).toBeVisible();
  await expect(resume.getByText("Resolve the remaining items before resuming.")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Resume agent" })).toBeDisabled();
  expect(backend.callsFor("resume_agent_run")).toHaveLength(0);
});

test("stale UI operation shows the native stale-version error without false success", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 5 })],
    operations: [
      makeOperation({
        decisionState: "approved",
        executionState: "not_started",
        runVersion: 5,
      }),
    ],
  });
  backend.failNext("execute_durable_operation", {
    code: "stale_run_version",
    message: "The durable run changed before the operation was executed.",
  });

  await openDurableWorkflow(page, backend);

  const operations = fileOperationsRegion(page);
  await expect(operations).toBeVisible();
  await operations.getByRole("button", { name: "Execute", exact: true }).click();

  await expect(operations.getByRole("alert")).toHaveText(
    "The durable run changed before the operation was executed.",
  );
  await expect(operations.getByText("Operation applied.")).toHaveCount(0);
  await expect(operations.getByText("succeeded", { exact: true })).toHaveCount(0);
  await expect(operations.getByText("not_started", { exact: true }).first()).toBeVisible();
  await expect(operations.getByRole("button", { name: "Execute", exact: true })).toBeVisible();
  await expect(operations.getByLabel("Operation result")).toHaveCount(0);
  expect(backend.callsFor("execute_durable_operation")).toHaveLength(1);
  expect(backend.callsFor("execute_durable_operation")[0]?.args).toMatchObject({
    operationId: "op-1",
    expectedRunVersion: 5,
  });
});

test("multiple operations block resume until every operation is resolved", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 8 })],
    operations: [
      makeOperation({
        id: "op-1",
        relativePath: "src/first.ts",
        decisionState: "approved",
        executionState: "succeeded",
        runVersion: 8,
      }),
      makeOperation({
        id: "op-2",
        toolCallId: "call-op-2",
        relativePath: "src/second.ts",
        changeKind: "create",
        toolName: "create_file",
        decisionState: "pending",
        executionState: "not_started",
        runVersion: 8,
      }),
    ],
    operationExtras: {
      "op-1": {
        baseContent: "first old content\n",
        proposedContent: "first new content\n",
      },
      "op-2": {
        baseContent: null,
        proposedContent: "second proposed content\n",
      },
    },
  });

  await openDurableWorkflow(page, backend);

  const operations = fileOperationsRegion(page);
  await expect(operations).toBeVisible();
  const resume = resumeRegion(page);
  await expect(resume.getByText("1 file operation awaiting approval")).toBeVisible();
  await expect(resume.getByText("Resolve the remaining items before resuming.")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Resume agent" })).toBeDisabled();
  await expect(
    operations.getByRole("button", { name: /src\/first\.ts/ }),
  ).toBeVisible();
  await expect(
    operations.getByRole("button", { name: /src\/second\.ts/ }),
  ).toBeVisible();
  expect(backend.callsFor("resume_agent_run")).toHaveLength(0);

  await operations.getByRole("button", { name: /src\/second\.ts/ }).click();
  await expect(operations.getByRole("group", { name: /Diff preview:/ })).toContainText(
    "second proposed content",
  );
  await operations.getByRole("button", { name: "Approve", exact: true }).click();

  await expect(
    operations.getByText(
      "Approved. The file has not been changed yet — execute the operation to apply it.",
    ),
  ).toBeVisible();
  await expect(resume.getByText("1 approved file operation not executed")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Resume agent" })).toBeDisabled();
  await operations.getByRole("button", { name: "Execute", exact: true }).click();

  await expect(operations.getByText("Operation applied.")).toBeVisible();
  await expect(resume.getByText("All operations and commands are resolved.")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Resume agent" })).toBeEnabled();
  expect(backend.callsFor("approve_durable_operation")).toHaveLength(1);
  expect(backend.callsFor("approve_durable_operation")[0]?.args).toMatchObject({
    operationId: "op-2",
    expectedRunVersion: 8,
  });
  expect(backend.callsFor("execute_durable_operation")).toHaveLength(1);
  expect(backend.callsFor("execute_durable_operation")[0]?.args).toMatchObject({
    operationId: "op-2",
    expectedRunVersion: 8,
  });
  expect(backend.callsFor("resume_agent_run")).toHaveLength(0);
});

test("duplicate resume activation sends a single native resume request", async ({ page }) => {
  const summary = "Duplicate-click guard finished once.";
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 11 })],
    operations: [
      makeOperation({
        decisionState: "approved",
        executionState: "succeeded",
        runVersion: 11,
      }),
    ],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "succeeded",
        exitCode: 0,
        runVersion: 11,
      }),
    ],
    messages: [makeUserMessage()],
    resumeSummary: summary,
  });
  const gate = createGate();
  backend.resumeGate = gate;

  await openDurableWorkflow(page, backend);
  await openChatFromSidebar(page);

  const resume = resumeRegion(page);
  const resumeButton = resume.getByRole("button", { name: "Resume agent" });
  await expect(resumeButton).toBeEnabled();
  await resumeButton.click();

  const busyButton = resume.getByRole("button", { name: "Resuming…" });
  await expect(busyButton).toBeVisible();
  await expect(busyButton).toBeDisabled();
  expect(backend.callsFor("resume_agent_run")).toHaveLength(1);

  await busyButton.click({ force: true, timeout: 1_000 }).catch(() => undefined);
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll("button"));
    const busy = buttons.find((button) => button.textContent?.includes("Resuming"));
    busy?.click();
  });
  expect(backend.callsFor("resume_agent_run")).toHaveLength(1);

  gate.release();
  await expect(page.getByText("Run completed.")).toBeVisible();
  await expect(page.getByRole("article").filter({ hasText: summary })).toBeVisible();
  expect(backend.callsFor("resume_agent_run")).toHaveLength(1);
  expect(backend.callsFor("refresh_durable_run_context")).toHaveLength(0);
  expect(backend.callsFor("append_message")).toHaveLength(1);
});

test("cancel run requests native cancellation and cancels approved file operations", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 4 })],
    operations: [
      makeOperation({
        decisionState: "approved",
        executionState: "not_started",
        runVersion: 4,
      }),
    ],
  });

  await openDurableWorkflow(page, backend);

  const controls = runControlsRegion(page);
  await expect(controls).toBeVisible();
  await expect(controls.getByRole("button", { name: "Cancel run", exact: true })).toBeVisible();
  await expect(controls.getByRole("button", { name: "Recover run", exact: true })).toHaveCount(0);
  await expect(
    fileOperationsRegion(page).getByRole("button", { name: "Execute", exact: true }),
  ).toBeVisible();

  await controls.getByRole("button", { name: "Cancel run", exact: true }).click();

  await expect(controls.getByRole("status")).toHaveText("Run cancelled.");
  await expect(controls.getByRole("button", { name: "Cancel run", exact: true })).toHaveCount(0);
  await expect(page.getByText("cancelled", { exact: true }).first()).toBeVisible();
  await expect(
    fileOperationsRegion(page).getByText("cancelled", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    fileOperationsRegion(page).getByText("not_required", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    fileOperationsRegion(page).getByRole("button", { name: "Execute", exact: true }),
  ).toHaveCount(0);
  expect(backend.callsFor("cancel_agent_run")).toHaveLength(1);
  expect(backend.callsFor("cancel_agent_run")[0]?.args).toMatchObject({
    runId: "run-1",
    expectedRunVersion: 4,
  });
});

test("stale lease offers recovery and recover run reconciles to interrupted", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [
      makeRun({
        status: "executing_tools",
        leaseOwner: "dead-owner",
        leaseExpiresAt: BASE_TIME,
        runVersion: 6,
      }),
    ],
  });

  await openDurableWorkflow(page, backend);

  await expect(page.getByText("Lease expired — recovery is available.")).toBeVisible();
  const controls = runControlsRegion(page);
  await expect(controls.getByRole("button", { name: "Cancel run", exact: true })).toBeVisible();
  await expect(controls.getByRole("button", { name: "Recover run", exact: true })).toBeVisible();
  await expect(resumeRegion(page)).toHaveCount(0);

  await controls.getByRole("button", { name: "Recover run", exact: true }).click();

  await expect(controls.getByRole("status")).toHaveText(
    "Run state reconciled: interrupted — explicit resume may be available.",
  );
  await expect(
    page.getByText("A model request outcome may be unknown; it will not be retried automatically."),
  ).toBeVisible();
  await expect(page.getByText("Lease expired — recovery is available.")).toHaveCount(0);
  await expect(page.getByText("interrupted", { exact: true }).first()).toBeVisible();
  await expect(resumeRegion(page)).toBeVisible();
  expect(backend.callsFor("recover_agent_run")).toHaveLength(1);
  expect(backend.callsFor("recover_agent_run")[0]?.args).toMatchObject({ runId: "run-1" });
});

test("approval state has no detectable WCAG 2.2 A/AA violations", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 4 })],
    operations: [makeOperation({ runVersion: 4 })],
    commands: [makeCommand({ runVersion: 4 })],
  });

  await openDurableWorkflow(page, backend);

  await expect(
    fileOperationsRegion(page).getByRole("button", { name: "Approve", exact: true }),
  ).toBeVisible();
  await expect(
    commandsRegion(page).getByRole("button", { name: "Approve", exact: true }),
  ).toBeVisible();
  await expectNoWcagViolations(page);
});

test("unknown-outcome and verification states have no detectable WCAG 2.2 A/AA violations", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 9 })],
    operations: [
      makeOperation({
        decisionState: "approved",
        executionState: "succeeded",
        runVersion: 9,
      }),
    ],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "unknown",
        unknownReason: "Process exit was not observed.",
        acknowledgedAt: null,
        verificationState: "required",
        verificationOutcome: null,
        preExecutionFingerprint: "fingerprint-before",
        errorCode: "command_outcome_unknown",
        errorMessage: "Process exit was not observed.",
        runVersion: 9,
      }),
    ],
  });

  await openDurableWorkflow(page, backend);

  const commands = commandsRegion(page);
  await expect(commands.getByText(UNKNOWN_COMMAND_WARNING)).toBeVisible();
  await expectNoWcagViolations(page);

  await commands
    .getByRole("button", { name: "Acknowledge unknown outcome", exact: true })
    .click();
  await expect(commands.getByRole("combobox", { name: "Verification outcome" })).toBeVisible();
  await expectNoWcagViolations(page);
});
