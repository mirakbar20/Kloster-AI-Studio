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
  "A command can reach files and the network outside the project. Approving opens a question from your system, and nothing runs until you press Run command.";

const UNKNOWN_COMMAND_WARNING =
  "The command may have run, but its result is unknown. It is not started again by itself.";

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
  return page.getByRole("region", { name: "Changes to files" });
}

function commandsRegion(page: Page) {
  return page.getByRole("region", { name: "Commands" });
}

function resumeRegion(page: Page) {
  return page.getByRole("region", { name: "Continue the task" });
}

function runControlsRegion(page: Page) {
  return page.getByRole("region", { name: "Stop or restore" });
}

const EXIT_CODE_LINE = /code -?\d+$/;

async function openChatFromSidebar(page: Page) {
  const sidebar = page.getByRole("complementary", { name: "Primary navigation" });
  await sidebar.getByRole("button", { name: /^Durable agent chat/ }).click();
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
  await expect(operations.getByRole("group", { name: /^Change preview/ })).toContainText(
    "const before = true;",
  );
  await expect(operations.getByRole("group", { name: /^Change preview/ })).toContainText(
    "const after = true;",
  );
  await expect(operations.getByText("Needs your decision", { exact: true })).toBeVisible();
  await expect(operations.getByRole("button", { name: "Reject", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Continue the task" })).toHaveCount(0);

  await operations.getByRole("button", { name: /^Approve (change|new file)$/ }).click();

  await expect(
    operations.getByText("Approved. The file has not changed yet. The next step writes it."),
  ).toBeVisible();
  await expect(operations.getByText("Written to the file.")).toHaveCount(0);
  await expect(operations.getByText("Written", { exact: true })).toHaveCount(0);
  await expect(operations.getByText("Approved, not written", { exact: true })).toBeVisible();
  await expect(
    operations.getByRole("button", { name: /^(Write to file|Create file)$/ }),
  ).toBeVisible();
  expect(backend.callsFor("approve_durable_operation")).toHaveLength(1);
  expect(backend.callsFor("approve_durable_operation")[0]?.args).toMatchObject({
    operationId: "op-1",
    expectedRunVersion: 4,
  });
  expect(backend.callsFor("execute_durable_operation")).toHaveLength(0);

  await operations.getByRole("button", { name: /^(Write to file|Create file)$/ }).click();

  await expect(operations.getByText("Written to the file.")).toBeVisible();
  await expect(operations.getByText("Written", { exact: true })).toBeVisible();
  await expect(operations.getByLabel("Result", { exact: true })).toContainText('"applied": true');
  await expect(operations.getByLabel("Result", { exact: true })).toContainText(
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
    resume.getByText("1 file change with an unknown result. Check the file"),
  ).toBeVisible();
  await expect(resume.getByRole("button", { name: "Continue" })).toBeDisabled();
  await expect(operations.getByText("Result unknown", { exact: true })).toBeVisible();
  await expect(operations.getByText("Written", { exact: true })).toHaveCount(0);

  await operations.getByRole("button", { name: "Check the file", exact: true }).click();

  await expect(operations.getByText("Written to the file.")).toBeVisible();
  await expect(operations.getByText("Written", { exact: true })).toBeVisible();
  await expect(resume.getByText("Kloster goes on with the results above.")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Continue" })).toBeEnabled();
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
  await expect(page.getByText("Waiting for your decision.")).toBeVisible();
  await expect(commands.getByText('pnpm test --filter "my app"').first()).toBeVisible();
  await expect(commands.getByText("Needs your decision", { exact: true })).toBeVisible();
  await expect(commands.getByRole("button", { name: "Run command", exact: true })).toHaveCount(0);

  await commands.getByRole("button", { name: "Approve command", exact: true }).click();

  await expect(commands.getByText("Approved. The command has not run yet.")).toBeVisible();
  await expect(commands.getByRole("status")).toHaveText("Approved. The command has not run yet.");
  await expect(commands.getByText("The command finished.", { exact: true })).toHaveCount(0);
  await expect(commands.getByText(/^Finished/)).toHaveCount(0);
  await expect(commands.getByText(EXIT_CODE_LINE)).toHaveCount(0);
  await expect(commands.getByText("Approved, not run", { exact: true })).toBeVisible();
  await expect(commands.getByRole("button", { name: "Run command", exact: true })).toBeVisible();
  expect(backend.callsFor("approve_durable_command")).toHaveLength(1);
  expect(backend.callsFor("approve_durable_command")[0]?.args).toMatchObject({
    commandId: "cmd-1",
    expectedRunVersion: 7,
  });
  expect(backend.callsFor("execute_durable_command")).toHaveLength(0);

  await commands.getByRole("button", { name: "Run command", exact: true }).click();

  await expect(commands.getByRole("status")).toHaveText("The command finished.");
  await expect(commands.getByText("Finished, code 0", { exact: true })).toBeVisible();
  await expect(commands.getByLabel("Output", { exact: true })).toContainText("all checks passed");
  await expect(commands.getByLabel("Result", { exact: true })).toContainText('"exitCode": 0');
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

  await expect(commands.getByRole("status")).toHaveText("Rejected. The command will not run.");
  await expect(commands.getByText("Rejected", { exact: true })).toBeVisible();
  await expect(commands.getByRole("button", { name: "Approve command", exact: true })).toHaveCount(
    0,
  );
  await expect(commands.getByRole("button", { name: "Run command", exact: true })).toHaveCount(0);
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
  await expect(commands.getByText("Running…", { exact: true })).toBeVisible();
  const cancelButton = commands.getByRole("button", { name: "Stop command", exact: true });
  await expect(cancelButton).toBeVisible();

  await cancelButton.click();

  await expect(commands.getByRole("status")).toHaveText(
    "Stop requested. The command is still running.",
  );
  await expect(commands.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(commands.getByRole("alert")).toHaveCount(0);
  await expect(commands.getByText(/^Finished/)).toHaveCount(0);
  await expect(commands.getByText(EXIT_CODE_LINE)).toHaveCount(0);
  await expect(commands.getByRole("button", { name: "Stop command", exact: true })).toHaveCount(0);
  expect(backend.callsFor("cancel_durable_command")).toHaveLength(1);
  expect(backend.callsFor("cancel_durable_command")[0]?.args).toMatchObject({
    commandId: "cmd-1",
    expectedRunVersion: 9,
  });
});

test("a command that runs out of time is not shown as finished", async ({ page }) => {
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
  await expect(commands.getByText(/stops after 120 s/)).toBeVisible();
  await commands.getByRole("button", { name: "Run command", exact: true }).click();

  await expect(commands.getByRole("alert")).toHaveText(
    "The command did not finish in the allowed time.",
  );
  await expect(commands.getByRole("alert")).not.toContainText("command_timed_out");
  await expect(commands.getByText("Ran out of time", { exact: true })).toBeVisible();
  await expect(commands.getByRole("status")).toHaveCount(0);
  await expect(commands.getByText("The command finished.", { exact: true })).toHaveCount(0);
  await expect(commands.getByText(/^Finished/)).toHaveCount(0);
  await expect(commands.getByText(EXIT_CODE_LINE)).toHaveCount(0);
  await expect(commands.getByLabel("Output", { exact: true })).toContainText(
    "partial output before timeout",
  );
  await expect(commands.getByLabel("Result", { exact: true })).toContainText('"timedOut": true');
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
  await expect(commands.getByRole("combobox", { name: "What happened" })).toHaveCount(0);
  await expect(
    commands.getByRole("button", { name: "I have seen this", exact: true }),
  ).toBeVisible();

  await commands.getByRole("button", { name: "I have seen this", exact: true }).click();

  await expect(commands.getByRole("combobox", { name: "What happened" })).toBeVisible();
  await expect(commands.getByRole("button", { name: "Save the result" })).toBeDisabled();
  await expect(commands.getByText(UNKNOWN_COMMAND_WARNING)).toBeVisible();
  await expect(commands.getByText("Result unknown", { exact: true })).toBeVisible();
  await expect(commands.getByText(/^Finished/)).toHaveCount(0);
  await expect(commands.getByText(EXIT_CODE_LINE)).toHaveCount(0);
  expect(backend.callsFor("acknowledge_durable_command_unknown")).toHaveLength(1);
  expect(backend.callsFor("acknowledge_durable_command_unknown")[0]?.args).toMatchObject({
    commandId: "cmd-1",
    expectedRunVersion: 9,
  });
  expect(backend.callsFor("verify_durable_command_unknown")).toHaveLength(0);
});

test("what the user records settles an unknown result without claiming that Kloster saw it", async ({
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
  const outcomeSelect = commands.getByRole("combobox", { name: "What happened" });
  await expect(outcomeSelect).toBeVisible();
  await expect(resumeRegion(page).getByRole("button", { name: "Continue" })).toBeDisabled();
  await expect(
    resumeRegion(page).getByText("1 command with an unknown result. Record what happened"),
  ).toBeVisible();

  await outcomeSelect.selectOption("completed");
  await commands
    .getByRole("textbox", { name: "Note" })
    .fill("I ran the suite manually and watched it pass.");
  await commands.getByRole("button", { name: "Save the result" }).click();

  const recorded = commands.getByRole("group", { name: "What you recorded" });
  await expect(recorded).toContainText("It ran to the end");
  await expect(
    commands.getByText("Note: I ran the suite manually and watched it pass.", { exact: true }),
  ).toBeVisible();
  await expect(recorded.getByText(/^Recorded \S/)).toBeVisible();
  await expect(
    commands.getByRole("status").filter({ hasText: /your own statement/ }),
  ).toBeVisible();
  await expect(commands.getByLabel("Result", { exact: true })).toContainText(
    '"userAttested": true',
  );
  await expect(commands.getByLabel("Result", { exact: true })).toContainText(
    '"observedExitCode": null',
  );
  await expect(commands.getByText("Result recorded by you", { exact: true })).toBeVisible();
  await expect(commands.getByText(/^Finished/)).toHaveCount(0);
  await expect(commands.getByText(EXIT_CODE_LINE)).toHaveCount(0);
  await expect(commands.getByText("The command finished.", { exact: true })).toHaveCount(0);
  await expect(resumeRegion(page).getByRole("button", { name: "Continue" })).toBeEnabled();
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
  await commands.getByRole("combobox", { name: "What happened" }).selectOption("partial");
  await commands
    .getByRole("textbox", { name: "Note" })
    .fill("Only one test subset appears to have run.");
  await commands.getByRole("button", { name: "Save the result" }).click();

  await expect(commands.getByRole("group", { name: "Still to be settled" })).toContainText(
    "It ran only in part",
  );
  await expect(commands.getByRole("status").filter({ hasText: /stays paused/ })).toBeVisible();
  await expect(commands.getByText("What you recorded")).toHaveCount(0);
  await expect(commands.getByText("Result recorded by you")).toHaveCount(0);
  await expect(commands.getByText("Result unknown", { exact: true })).toBeVisible();
  await expect(commands.getByText(/^Finished/)).toHaveCount(0);
  await expect(commands.getByLabel("Result", { exact: true })).toHaveCount(0);
  const resume = resumeRegion(page);
  await expect(resume.getByText("1 command that ran only in part or is not settled")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Continue" })).toBeDisabled();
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
    resume.getByText("1 command with an unknown result. Record what happened"),
  ).toBeVisible();
  await expect(resume.getByText("Settle these first:")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Continue" })).toBeDisabled();
  await expect(resume.getByText("Kloster goes on with the results above.")).toHaveCount(0);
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
  await expect(resume.getByText("Kloster goes on with the results above.")).toBeVisible();
  const resumeButton = resume.getByRole("button", { name: "Continue" });
  await expect(resumeButton).toBeEnabled();

  await resumeButton.click();

  await expect(page.getByText("The task finished.", { exact: true })).toBeVisible();
  await expect(page.getByRole("article").filter({ hasText: summary })).toBeVisible();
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
  await expect(resume.getByText(/^Kloster goes on from the last saved step/)).toBeVisible();
  await resume.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByText("The task finished.", { exact: true })).toBeVisible();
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
  await expect(commands.getByText("Running…", { exact: true })).toBeVisible();
  await expect(commands.getByRole("button", { name: "Stop command", exact: true })).toBeVisible();
  await expect(resumeRegion(page)).toHaveCount(0);

  const commandListCallsBeforeReload = backend.callsFor("list_durable_commands").length;
  await page.reload();

  await expect(commandsRegion(page)).toBeVisible();
  await expect(commandsRegion(page).getByText("Running…", { exact: true })).toBeVisible();
  await expect(
    commandsRegion(page).getByRole("button", { name: "Stop command", exact: true }),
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

  await expect(
    page.getByRole("complementary", { name: "Side panel" }).getByText("Waiting for your decision."),
  ).toBeVisible();
  await expect(
    fileOperationsRegion(page).getByRole("button", { name: "Approve change", exact: true }),
  ).toBeVisible();
  await expect(
    commandsRegion(page).getByRole("button", { name: "Approve command", exact: true }),
  ).toBeVisible();
  const resume = resumeRegion(page);
  await expect(resume.getByText("1 file change waiting for your decision")).toBeVisible();
  await expect(resume.getByText("1 command waiting for your decision")).toBeVisible();
  await expect(resume.getByText("Settle these first:")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Continue" })).toBeDisabled();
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
  await operations.getByRole("button", { name: /^(Write to file|Create file)$/ }).click();

  await expect(operations.getByRole("alert")).toHaveText(
    "The task changed in the meantime. Look at it again and repeat.",
  );
  await expect(operations.getByText("Written to the file.")).toHaveCount(0);
  await expect(operations.getByText("Written", { exact: true })).toHaveCount(0);
  await expect(operations.getByText("Approved, not written", { exact: true })).toBeVisible();
  await expect(
    operations.getByRole("button", { name: /^(Write to file|Create file)$/ }),
  ).toBeVisible();
  await expect(operations.getByLabel("Result", { exact: true })).toHaveCount(0);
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
  await expect(resume.getByText("1 file change waiting for your decision")).toBeVisible();
  await expect(resume.getByText("Settle these first:")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Continue" })).toBeDisabled();
  await expect(operations.getByRole("button", { name: /src\/first\.ts/ })).toBeVisible();
  await expect(operations.getByRole("button", { name: /src\/second\.ts/ })).toBeVisible();
  expect(backend.callsFor("resume_agent_run")).toHaveLength(0);

  await operations.getByRole("button", { name: /src\/second\.ts/ }).click();
  await expect(operations.getByRole("group", { name: /^Change preview/ })).toContainText(
    "second proposed content",
  );
  await operations.getByRole("button", { name: /^Approve (change|new file)$/ }).click();

  await expect(
    operations.getByText("Approved. The file has not changed yet. The next step writes it."),
  ).toBeVisible();
  await expect(resume.getByText("1 approved file change not written")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Continue" })).toBeDisabled();
  await operations.getByRole("button", { name: /^(Write to file|Create file)$/ }).click();

  await expect(operations.getByText("Written to the file.")).toBeVisible();
  await expect(resume.getByText("Kloster goes on with the results above.")).toBeVisible();
  await expect(resume.getByRole("button", { name: "Continue" })).toBeEnabled();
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
  const resumeButton = resume.getByRole("button", { name: "Continue" });
  await expect(resumeButton).toBeEnabled();
  await resumeButton.click();

  const busyButton = resume.getByRole("button", { name: "Continuing…" });
  await expect(busyButton).toBeVisible();
  await expect(busyButton).toBeDisabled();
  expect(backend.callsFor("resume_agent_run")).toHaveLength(1);

  await busyButton.click({ force: true, timeout: 1_000 }).catch(() => undefined);
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll("button"));
    const busy = buttons.find((button) => button.textContent?.includes("Continuing"));
    busy?.click();
  });
  expect(backend.callsFor("resume_agent_run")).toHaveLength(1);

  gate.release();
  await expect(page.getByText("The task finished.", { exact: true })).toBeVisible();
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
  await expect(controls.getByRole("button", { name: "Stop the task", exact: true })).toBeVisible();
  await expect(controls.getByRole("button", { name: "Restore the task", exact: true })).toHaveCount(
    0,
  );
  await expect(
    fileOperationsRegion(page).getByRole("button", { name: "Write to file", exact: true }),
  ).toBeVisible();

  await controls.getByRole("button", { name: "Stop the task", exact: true }).click();

  await expect(controls.getByRole("status")).toHaveText("Task stopped.");
  await expect(controls.getByRole("button", { name: "Stop the task", exact: true })).toHaveCount(0);
  await expect(fileOperationsRegion(page).getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(
    fileOperationsRegion(page).getByRole("button", { name: "Write to file", exact: true }),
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

  await expect(page.getByText("The task lost its place. You can restore it below.")).toBeVisible();
  const controls = runControlsRegion(page);
  await expect(controls.getByRole("button", { name: "Stop the task", exact: true })).toBeVisible();
  await expect(
    controls.getByRole("button", { name: "Restore the task", exact: true }),
  ).toBeVisible();
  await expect(resumeRegion(page)).toHaveCount(0);

  await controls.getByRole("button", { name: "Restore the task", exact: true }).click();

  await expect(controls.getByRole("status")).toHaveText("Restored. The task is interrupted.");
  await expect(
    page.getByText(
      "It is not known whether the model received the last request. It is not sent again by itself.",
    ),
  ).toBeVisible();
  await expect(page.getByText("The task lost its place. You can restore it below.")).toHaveCount(0);
  await expect(
    page.getByText("Stopped before it finished.", { exact: true }).first(),
  ).toBeVisible();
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
    fileOperationsRegion(page).getByRole("button", { name: "Approve change", exact: true }),
  ).toBeVisible();
  await expect(
    commandsRegion(page).getByRole("button", { name: "Approve command", exact: true }),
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

  await commands.getByRole("button", { name: "I have seen this", exact: true }).click();
  await expect(commands.getByRole("combobox", { name: "What happened" })).toBeVisible();
  await expectNoWcagViolations(page);
});

test("a page is read only after its whole address was approved", async ({ page }) => {
  const address = "https://docs.example.com/guide/install?version=2";
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 4 })],
    commands: [
      makeCommand({
        runVersion: 4,
        program: "web:",
        arguments: [address],
        displayCommand: address,
        reason: "Check how it is installed",
        page: { address, start: 0 },
      }),
    ],
  });
  await openDurableWorkflow(page, backend);
  const commands = commandsRegion(page);
  await expect(commands.getByRole("definition")).toHaveText(address);
  await expect(commands.getByText(/without your sign-ins/)).toBeVisible();
  await expectNoWcagViolations(page);

  await commands.getByRole("button", { name: "Approve reading" }).click();
  await expect.poll(() => backend.callsFor("approve_durable_command").length).toBe(1);
  expect(backend.callsFor("execute_durable_command")).toHaveLength(0);
  await commands.getByRole("button", { name: "Read the page" }).click();
  await expect.poll(() => backend.callsFor("execute_durable_command").length).toBe(1);
});

test("an applied change is undone with one button", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "completed", runVersion: 6 })],
    operations: [
      makeOperation({ runVersion: 6, decisionState: "approved", executionState: "succeeded" }),
    ],
  });
  await openDurableWorkflow(page, backend);
  const undo = page.getByRole("button", { name: "Undo this change" }).first();
  await undo.click();
  await expect
    .poll(() => backend.callsFor("undo_durable_operation").map((call) => call.args))
    .toEqual([{ operationId: "op-1" }]);
  await expect(undo).toBeHidden();
  await expect(
    fileOperationsRegion(page).getByText("Undone", { exact: true }).first(),
  ).toBeVisible();
  await expectNoWcagViolations(page);
});
