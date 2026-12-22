import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  BASE_TIME,
  DurableMockBackend,
  makeCommand,
  makeCompletion,
  makeOperation,
  makeParser,
  makeReceipt,
  makeRun,
  makeUserMessage,
  makeVerification,
  openDurableWorkspace,
} from "./fixtures/durable-workflow";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function openChatFromSidebar(page: Page) {
  const sidebar = page.getByRole("complementary", { name: "Primary navigation" });
  await sidebar.getByRole("button", { name: /Durable agent chat/ }).click();
  await expect(page.getByRole("heading", { name: "Conversations" })).toBeVisible();
}

async function expectNoWcagViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    results.violations
      .map(
        (violation) =>
          `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
      )
      .join("\n"),
  ).toBe("");
}

function chatActivity(page: Page) {
  return page.getByRole("region", { name: "Agent run activity" });
}

function chatVerification(page: Page) {
  return chatActivity(page).getByRole("region", { name: "Run verification summary" });
}

function panelVerification(page: Page) {
  return page.getByRole("region", { name: "Verification", exact: true });
}

test("default workspace surfaces recorded plan, activity, and pending approval banner across reload", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [
      makeRun({
        status: "awaiting_approval",
        runVersion: 4,
        planRecorded: true,
        plan: ["Inspect src/main.ts", "Edit src/main.ts"],
        stepsUsed: 1,
        toolCallsUsed: 2,
      }),
    ],
    operations: [makeOperation({ runVersion: 4 })],
    messages: [makeUserMessage({ content: "Apply the requested change" })],
  });

  await openDurableWorkspace(page, backend, {
    rightPanelOpen: false,
    rightPanelTab: "context",
  });
  await openChatFromSidebar(page);

  const activity = page.getByRole("region", { name: "Agent run activity" });
  await expect(activity).toBeVisible();
  await expect(activity.getByText("Recorded plan (informational)")).toBeVisible();
  await expect(activity.getByRole("list", { name: "Recorded plan steps" })).toContainText(
    "Inspect src/main.ts",
  );
  await expect(activity.getByRole("list", { name: "Recorded plan steps" })).toContainText(
    "Edit src/main.ts",
  );
  await expect(
    activity
      .getByRole("list", { name: "Run activity" })
      .getByText("modify src/main.ts", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Starting the agent…")).toHaveCount(0);

  const banner = page.getByRole("region", { name: "Agent attention" });
  await expect(banner).toBeVisible();
  await expect(banner.getByText("Awaiting approval")).toBeVisible();
  await expect(banner.getByText("1 approval pending")).toBeVisible();
  await expectNoWcagViolations(page);

  await page.reload();
  await openChatFromSidebar(page);
  await expect(page.getByRole("region", { name: "Agent attention" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Agent run activity" })).toContainText(
    "Recorded plan (informational)",
  );

  await page
    .getByRole("region", { name: "Agent attention" })
    .getByRole("button", { name: "Review approvals" })
    .click();
  await expect(page.getByRole("region", { name: "File operations" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Changes\s*1/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Agent\s*1/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Agent\s*1/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("active durable run disables sending and cancels only after native confirmation", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [
      makeRun({
        status: "executing_model",
        runVersion: 2,
        planRecorded: true,
        plan: ["Inspect the project", "Apply the change"],
        leaseOwner: "lease-owner-1",
        leaseEpoch: 1,
        leaseExpiresAt: BASE_TIME + 60_000,
      }),
    ],
    messages: [makeUserMessage({ content: "Apply the requested change" })],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const activity = page.getByRole("region", { name: "Agent run activity" });
  await expect(activity.getByText("Executing model", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send message" })).toBeDisabled();
  const cancel = activity.getByRole("button", { name: "Cancel run" });
  await expect(cancel).toBeVisible();
  expect(backend.callsFor("cancel_agent_run")).toHaveLength(0);

  await cancel.click();

  await expect(activity.getByText("Run cancelled.")).toBeVisible();
  await expect(activity.getByText("cancelled", { exact: true })).toBeVisible();
  expect(backend.callsFor("cancel_agent_run")).toHaveLength(1);
  expect(backend.callsFor("cancel_agent_run")[0]?.args).toMatchObject({
    runId: "run-1",
    expectedRunVersion: 2,
  });
});

test("approved operation pending or active is discoverable from Chat and opens Agent review", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 7 })],
    operations: [
      makeOperation({
        decisionState: "approved",
        executionState: "not_started",
        runVersion: 7,
      }),
    ],
    messages: [makeUserMessage({ content: "Apply the requested change" })],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const banner = page.getByRole("region", { name: "Agent attention" });
  await expect(banner.getByText("1 operation pending or active")).toBeVisible();
  await expect(banner.getByRole("button", { name: "Review workflow" })).toBeVisible();
  await banner.getByRole("button", { name: "Review workflow" }).click();

  const operations = page.getByRole("region", { name: "File operations" });
  await expect(operations).toBeVisible();
  await expect(operations.getByRole("button", { name: "Execute", exact: true })).toBeVisible();
  await expect(operations.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);
});

test("durable command result renders parsed test summary alongside output", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_operation_results", runVersion: 8 })],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "succeeded",
        exitCode: 0,
        stdout: "Tests  3 passed (3)\nrun finished",
        runVersion: 8,
      }),
    ],
  });

  await openDurableWorkspace(page, backend, {
    rightPanelOpen: true,
    rightPanelTab: "workflow",
  });

  const commands = page.getByRole("region", { name: "Commands" });
  await expect(commands).toBeVisible();
  const summary = commands.getByRole("group", { name: "Test summary" });
  await expect(summary).toBeVisible();
  await expect(summary).toContainText("3 passed");
  await expect(commands.getByLabel("Command stdout")).toContainText("Tests  3 passed (3)");
});

test("Home mode selection survives into Chat and New task starts a fresh draft", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [],
    messages: [makeUserMessage({ content: "Existing conversation message" })],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  const homeMode = page
    .getByRole("button")
    .filter({ hasText: "Plan multi-step work, use scoped tools" });
  await homeMode.click();
  await expect(homeMode).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Open Chat to start a task" }).click();

  const composerMode = page.getByRole("group", { name: "Working mode" });
  await expect(composerMode.getByRole("button", { name: "Agent" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("textbox", { name: "Describe a task" })).toHaveValue("");

  await openChatFromSidebar(page);
  await expect(page.getByText("Existing conversation message")).toBeVisible();
  const sidebar = page.getByRole("complementary", { name: "Primary navigation" });
  await sidebar.getByRole("button", { name: /New task/ }).click();
  await expect(page.getByRole("textbox", { name: "Describe a task" })).toHaveValue("");
  await expect(page.getByText("Existing conversation message")).toHaveCount(0);
});

test("completed run without verification stays unverified and model-reported success cannot override it", async ({
  page,
}) => {
  const modelSummary = "All tests passed and everything is verified.";
  const backend = new DurableMockBackend({
    runs: [
      makeRun({
        status: "completed",
        runVersion: 9,
        summary: modelSummary,
      }),
    ],
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const activity = chatActivity(page);
  const badge = activity.getByText("Run completed · Unverified", { exact: true });
  await expect(badge).toBeVisible();
  await expect(badge).not.toHaveClass(/text-success/);
  await expect(activity.getByText("Model-reported summary", { exact: true })).toBeVisible();
  await expect(
    activity.getByText("Reported by the model — not verified by evidence."),
  ).toBeVisible();
  await expect(activity.getByText(modelSummary)).toBeVisible();
  await expect(activity.getByText("Recorded plan (informational)")).toHaveCount(0);
  await expect(activity.getByText("Verification passed")).toHaveCount(0);

  const verification = chatVerification(page);
  await expect(verification.getByText("No verification", { exact: true })).toBeVisible();
  await expect(verification.getByText("No checks recorded")).toBeVisible();
  await expect(
    verification.getByText("No verification recorded for this run."),
  ).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);
  await expectNoWcagViolations(page);

  await verification.getByRole("button", { name: "Review verification" }).click();
  const panel = panelVerification(page);
  await expect(panel).toBeVisible();
  const assessment = panel.getByRole("group", { name: "Completion assessment" });
  await expect(assessment.getByText("Unverified", { exact: true })).toBeVisible();
  await expect(assessment.getByText("Model-reported summary")).toBeVisible();
  await expect(assessment.getByText(modelSummary)).toBeVisible();
  await expect(
    panel.getByRole("group", { name: "Current verification" }).getByText("No verification"),
  ).toBeVisible();
});

test("unrelated successful command does not confirm verification", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [
      makeRun({
        status: "completed",
        runVersion: 6,
        summary: "Listed the directory.",
      }),
    ],
    commands: [
      makeCommand({
        id: "cmd-ls",
        program: "ls",
        arguments: ["-la"],
        reason: "List project files",
        decisionState: "approved",
        executionState: "succeeded",
        exitCode: 0,
        stdout: "package.json\nsrc\n",
        finishedAt: BASE_TIME + 2_000,
        runVersion: 6,
      }),
    ],
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const activity = chatActivity(page);
  await expect(activity.getByText("Run completed · Unverified", { exact: true })).toBeVisible();
  await expect(activity.getByText("Run completed · Verification passed")).toHaveCount(0);

  const verification = chatVerification(page);
  await expect(verification.getByText("Unverified", { exact: true })).toBeVisible();
  await expect(verification.getByText("ls -la")).toBeVisible();
  await expect(verification.getByText("Observed exit code")).toBeVisible();
  await expect(verification.getByText("exit 0", { exact: true })).toBeVisible();
  await expect(
    verification.getByText("Verification is unverified — no observed passing check confirms this run."),
  ).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);

  await verification.getByRole("button", { name: "Review verification" }).click();
  const assessment = panelVerification(page).getByRole("group", {
    name: "Completion assessment",
  });
  await expect(assessment.getByText("Unverified", { exact: true })).toBeVisible();
  await expectNoWcagViolations(page);
});

test("recognized fresh verification shows passed and verification confirmed with scoped checks", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [
      makeRun({
        status: "completed",
        runVersion: 8,
        summary: "Updated auth and ran tests.",
      }),
    ],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "succeeded",
        exitCode: 0,
        stdout: "Tests  3 passed (3)\nrun finished",
        finishedAt: BASE_TIME + 4_000,
        runVersion: 8,
      }),
    ],
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const activity = chatActivity(page);
  const badge = activity.getByText("Run completed · Verification passed", { exact: true });
  await expect(badge).toBeVisible();
  await expect(badge).toHaveClass(/text-success/);

  const verification = chatVerification(page);
  const passed = verification.getByText("Passed", { exact: true });
  await expect(passed).toBeVisible();
  await expect(passed).toHaveClass(/text-success/);
  await expect(verification.getByText("1 check", { exact: true })).toBeVisible();
  await expect(verification.getByText("pnpm test", { exact: true })).toBeVisible();
  await expect(verification.getByText("exit 0", { exact: true })).toBeVisible();
  await expect(verification.getByText("Observed exit code")).toBeVisible();
  await expect(verification.getByText("3 passed", { exact: true })).toBeVisible();
  await expect(verification.getByText("high confidence", { exact: true })).toBeVisible();
  await expect(verification.getByText("Verification passed · 1 check")).toBeVisible();
  await expect(verification.getByText(/other behavior is not verified/i)).toBeVisible();
  await expectNoWcagViolations(page);

  await verification.getByRole("button", { name: "Review verification" }).click();
  const panel = panelVerification(page);
  await expect(panel).toBeVisible();
  const assessment = panel.getByRole("group", { name: "Completion assessment" });
  await expect(assessment.getByText("Verification confirmed", { exact: true })).toBeVisible();
  const current = panel.getByRole("group", { name: "Current verification" });
  await expect(current.getByText("Passed", { exact: true })).toBeVisible();
  await expect(current.getByText("exit 0", { exact: true })).toBeVisible();
  const historySummary = panel.locator("summary").filter({ hasText: "Verification history" });
  await expect(historySummary).toContainText("1");
  await expectNoWcagViolations(page);
});

test("failing test shows failure tail and never a green passed state", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [
      makeRun({
        status: "completed",
        runVersion: 8,
        summary: "All tests passed.",
      }),
    ],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "failed",
        exitCode: 1,
        stdout: "Tests  3 passed, 1 failed (4)\nFAIL src/auth.test.ts",
        stderr: "AssertionError: expected 200",
        finishedAt: BASE_TIME + 4_000,
        runVersion: 8,
      }),
    ],
    commandExtras: {
      "cmd-1": {
        receipt: {
          executionState: "failed",
          exitCode: 1,
          evidenceKind: "observed_exit",
          freshness: "unknown",
          staleReasons: ["execution_not_successful"],
          parser: makeParser({
            passed: 3,
            failed: 1,
            failureNames: ["auth rejects expired token"],
          }),
          stdoutTail: "Tests  3 passed, 1 failed (4)\nFAIL src/auth.test.ts",
          stderrTail: "AssertionError: expected 200\nFAIL src/auth.test.ts",
        },
      },
    },
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const activity = chatActivity(page);
  await expect(activity.getByText("Run completed · Partially verified", { exact: true })).toBeVisible();
  await expect(activity.getByText("Run completed · Verification passed")).toHaveCount(0);
  await expect(activity.getByText("Model-reported summary", { exact: true })).toBeVisible();
  await expect(activity.getByText("All tests passed.")).toBeVisible();

  const verification = chatVerification(page);
  await expect(verification.getByText("Failed", { exact: true }).first()).toBeVisible();
  await expect(verification.getByText("exit 1", { exact: true })).toBeVisible();
  await expect(verification.getByText("1 failed", { exact: true })).toBeVisible();
  await expect(verification.getByText("auth rejects expired token")).toBeVisible();
  await expect(
    verification.locator("p").filter({ hasText: "Failure tail:" }),
  ).toContainText("FAIL src/auth.test.ts");
  await expect(verification.getByText(/at least one recorded check did not pass/)).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);
  await expectNoWcagViolations(page);

  await verification.getByRole("button", { name: "Review failed check" }).click();
  const panel = panelVerification(page);
  await expect(panel).toBeVisible();
  const current = panel.getByRole("group", { name: "Current verification" });
  await expect(current.getByText("Failed", { exact: true })).toBeVisible();
  await expect(current.getByText("auth rejects expired token")).toBeVisible();
  await expect(current.getByLabel("Verification stderr tail")).toContainText(
    "FAIL src/auth.test.ts",
  );
  await expectNoWcagViolations(page);
});

test("truncated output shows omitted markers and is never treated as passed", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [
      makeRun({
        status: "completed",
        runVersion: 8,
        summary: "Tests passed.",
      }),
    ],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "succeeded",
        exitCode: 0,
        outputTruncated: true,
        stdout: "Tests  2 passed (2)\n[... output omitted: 4096 characters ...]\nrun finished",
        finishedAt: BASE_TIME + 4_000,
        runVersion: 8,
      }),
    ],
    commandExtras: {
      "cmd-1": {
        receipt: {
          stdoutTruncated: true,
          stderrTruncated: false,
          omittedOutput: true,
          freshness: "fresh",
          staleReasons: [],
          parser: makeParser({
            passed: 2,
            failed: 0,
            confidence: "low",
            truncatedInput: true,
          }),
          stdoutHead: "Tests  2 passed (2)",
          stdoutTail: "run finished",
        },
      },
    },
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const activity = chatActivity(page);
  await expect(activity.getByText("Run completed · Partially verified", { exact: true })).toBeVisible();
  await expect(activity.getByText("Run completed · Verification passed")).toHaveCount(0);
  await expect(activity.getByText("Passed", { exact: true })).toHaveCount(0);

  const verification = chatVerification(page);
  await expect(verification.getByText("Unverified", { exact: true })).toBeVisible();
  await expect(verification.getByText(/Output was truncated/)).toBeVisible();
  await expect(verification.getByText(/Some output was omitted/)).toBeVisible();
  await expect(verification.getByText(/Parser input was truncated/)).toBeVisible();
  await expect(verification.getByText("low confidence", { exact: true })).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);

  await verification.getByRole("button", { name: "Review verification" }).click();
  const panel = panelVerification(page);
  const current = panel.getByRole("group", { name: "Current verification" });
  await expect(
    current.getByText("Output was truncated — verification evidence is incomplete."),
  ).toBeVisible();
  await expect(
    current.getByText("Parser input was truncated — parsed test counts may be incomplete."),
  ).toBeVisible();
  await expect(
    current.getByText("Some output was omitted from this bounded preview."),
  ).toBeVisible();
  await expectNoWcagViolations(page);
});

test("timeout evidence is distinct from an exit-code failure and keeps the effective timeout", async ({
  page,
}) => {
  const run = makeRun({
    status: "completed",
    runVersion: 8,
    summary: "Ran the test suite.",
  });
  const backend = new DurableMockBackend({
    runs: [run],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "timed_out",
        timeoutSeconds: 120,
        exitCode: null,
        stdout: "partial output before timeout",
        finishedAt: BASE_TIME + 120_000,
        runVersion: 8,
      }),
    ],
    commandExtras: {
      "cmd-1": {
        receipt: {
          executionState: "timed_out",
          evidenceKind: "timed_out",
          timedOut: true,
          terminationConfirmed: true,
          exitCode: null,
          freshness: "unknown",
          staleReasons: ["timed_out"],
          parser: null,
          stdoutTail: "partial output before timeout",
        },
      },
    },
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const activity = chatActivity(page);
  const verification = chatVerification(page);
  await expect(activity.getByText("Run completed · Partially verified", { exact: true })).toBeVisible();
  await expect(verification.getByText("Partial", { exact: true })).toBeVisible();
  await expect(verification.getByText("timed_out", { exact: true })).toBeVisible();
  await expect(verification.getByText("Timed out — no completed exit code")).toBeVisible();
  await expect(verification.getByText("timeout 120s")).toBeVisible();
  await expect(verification.getByText(/^exit \d+$/)).toHaveCount(0);
  await expect(verification.getByText("Failed", { exact: true })).toHaveCount(0);
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);
  await expectNoWcagViolations(page);

  backend.patchCommand("cmd-1", {
    executionState: "failed",
    exitCode: 7,
    stdout: "test run crashed",
  });
  backend.setCommandReceipt("cmd-1", {
    executionState: "failed",
    exitCode: 7,
    evidenceKind: "observed_exit",
    timedOut: false,
    terminationConfirmed: true,
    freshness: "unknown",
    staleReasons: ["execution_not_successful"],
    parser: null,
    stdoutTail: "test run crashed with exit 7",
  });
  await page.reload();
  await openChatFromSidebar(page);

  const reloadedVerification = chatVerification(page);
  await expect(reloadedVerification.getByText("Failed", { exact: true }).first()).toBeVisible();
  await expect(reloadedVerification.getByText("exit 7", { exact: true })).toBeVisible();
  await expect(reloadedVerification.getByText(/Timed out/)).toHaveCount(0);
  await expect(reloadedVerification.getByText("timed_out", { exact: true })).toHaveCount(0);
  await expect(
    reloadedVerification.locator("p").filter({ hasText: "Failure tail:" }),
  ).toContainText("exit 7");
});

test("cancelled, unknown, and user-attested outcomes are labelled truthfully and never passed", async ({
  page,
}) => {
  const run = makeRun({
    status: "completed",
    runVersion: 8,
    summary: "Stopped early.",
  });
  const command = makeCommand({
    id: "cmd-1",
    decisionState: "approved",
    executionState: "cancelled",
    exitCode: null,
    finishedAt: BASE_TIME + 3_000,
    runVersion: 8,
  });
  const backend = new DurableMockBackend({
    runs: [run],
    commands: [command],
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  let activity = chatActivity(page);
  let verification = chatVerification(page);
  await expect(activity.getByText("Run completed · Partially verified", { exact: true })).toBeVisible();
  await expect(verification.getByText("Cancelled — no completed exit")).toBeVisible();
  await expect(verification.getByText("Partial", { exact: true })).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);
  await expectNoWcagViolations(page);

  const unknownReceipt = makeReceipt(command, {
    executionState: "unknown",
    evidenceKind: "unknown",
    exitCode: null,
    terminationConfirmed: false,
    freshness: "unknown",
    staleReasons: ["outcome_unknown"],
    parser: null,
  });
  backend.setCompletion(makeCompletion(run, { kind: "unverified", reportedSummary: run.summary ?? "" }));
  backend.setVerification(
    makeVerification({
      status: "unverified",
      receipts: [unknownReceipt],
      currentReceipt: unknownReceipt,
      staleReasons: ["outcome_unknown"],
    }),
  );
  await page.reload();
  await openChatFromSidebar(page);

  activity = chatActivity(page);
  verification = chatVerification(page);
  await expect(activity.getByText("Run completed · Unverified", { exact: true })).toBeVisible();
  await expect(verification.getByText("Unverified", { exact: true })).toBeVisible();
  await expect(verification.getByText("Unknown outcome — exit status not observed")).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);

  const attestedReceipt = makeReceipt(command, {
    executionState: "unknown",
    evidenceKind: "user_attested",
    exitCode: null,
    terminationConfirmed: false,
    freshness: "unknown",
    staleReasons: ["user_attested"],
    parser: null,
  });
  backend.setCompletion(
    makeCompletion(run, { kind: "partially_verified", reportedSummary: run.summary ?? "" }),
  );
  backend.setVerification(
    makeVerification({
      status: "unverified",
      receipts: [attestedReceipt],
      currentReceipt: attestedReceipt,
      staleReasons: ["user_attested"],
    }),
  );
  await page.reload();
  await openChatFromSidebar(page);

  verification = chatVerification(page);
  await expect(verification.getByText("Unverified", { exact: true })).toBeVisible();
  await expect(verification.getByText("User-attested — no observed exit code")).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);
  await expect(
    verification.getByText("Stale evidence — re-verification required."),
  ).toHaveCount(0);
  await expectNoWcagViolations(page);
});

test("stale verification after workspace change requires re-verification before passing again", async ({
  page,
}) => {
  const run = makeRun({
    status: "completed",
    runVersion: 8,
    workspaceFingerprint: "fp-workspace-1",
    summary: "Updated and tested.",
  });
  const backend = new DurableMockBackend({
    runs: [run],
    commands: [
      makeCommand({
        decisionState: "approved",
        executionState: "succeeded",
        exitCode: 0,
        stdout: "Tests  3 passed (3)",
        finishedAt: BASE_TIME + 4_000,
        runVersion: 8,
      }),
    ],
    commandExtras: {
      "cmd-1": {
        receipt: {
          fingerprintAfter: "fp-workspace-1",
          parser: makeParser(),
        },
      },
    },
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const activity = chatActivity(page);
  await expect(activity.getByText("Run completed · Verification passed", { exact: true })).toBeVisible();
  await expect(chatVerification(page).getByText("Passed", { exact: true })).toBeVisible();

  backend.patchRun("run-1", { workspaceFingerprint: "fp-workspace-2" });
  await page.reload();
  await openChatFromSidebar(page);

  await expect(activity.getByText("Run completed · Partially verified", { exact: true })).toBeVisible();
  const staleVerification = chatVerification(page);
  await expect(staleVerification.getByText("Stale", { exact: true })).toBeVisible();
  await expect(
    staleVerification.getByText("Stale evidence — re-verification required."),
  ).toBeVisible();
  await expect(staleVerification.getByText("Workspace changed since verification")).toBeVisible();
  await expect(staleVerification.getByText("Passed", { exact: true })).toHaveCount(0);
  await expectNoWcagViolations(page);

  backend.setCommandReceipt("cmd-1", {
    fingerprintAfter: "fp-workspace-2",
    parser: makeParser(),
  });
  await page.reload();
  await openChatFromSidebar(page);

  await expect(activity.getByText("Run completed · Verification passed", { exact: true })).toBeVisible();
  const freshVerification = chatVerification(page);
  await expect(freshVerification.getByText("Passed", { exact: true })).toBeVisible();
  await expect(
    freshVerification.getByText("Stale evidence — re-verification required."),
  ).toHaveCount(0);
  await expect(freshVerification.getByText("Workspace changed since verification")).toHaveCount(0);
});

test("reload preserves verification evidence and receipt history from the native timeline", async ({
  page,
}) => {
  const run = makeRun({
    status: "completed",
    runVersion: 10,
    workspaceFingerprint: "fp-workspace-2",
    summary: "Verified with history.",
  });
  const olderCommand = makeCommand({
    id: "cmd-old",
    arguments: ["test", "--runInBand"],
    decisionState: "approved",
    executionState: "succeeded",
    exitCode: 0,
    stdout: "Tests  2 passed (2)",
    finishedAt: BASE_TIME + 1_000,
    runVersion: 10,
  });
  const currentCommand = makeCommand({
    id: "cmd-current",
    arguments: ["test", "--coverage"],
    decisionState: "approved",
    executionState: "succeeded",
    exitCode: 0,
    stdout: "Tests  3 passed (3)",
    finishedAt: BASE_TIME + 6_000,
    runVersion: 10,
  });
  const staleReceipt = makeReceipt(
    olderCommand,
    {
      freshness: "stale",
      staleReasons: ["workspace_changed_since_verification"],
      fingerprintAfter: "fp-workspace-1",
      parser: makeParser({ passed: 2, failed: 0 }),
    },
    { workspaceFingerprint: "fp-workspace-2" },
  );
  const currentReceipt = makeReceipt(
    currentCommand,
    {
      freshness: "fresh",
      staleReasons: [],
      fingerprintAfter: "fp-workspace-2",
      parser: makeParser({ passed: 3, failed: 0 }),
    },
    { workspaceFingerprint: "fp-workspace-2" },
  );
  const verification = makeVerification({
    status: "passed",
    receipts: [staleReceipt, currentReceipt],
    currentReceipt,
    staleReasons: [],
  });
  const completion = makeCompletion(run, {
    kind: "verification_confirmed",
    reportedSummary: "Verified with history.",
    verificationResults: [
      {
        commandId: currentReceipt.commandId,
        commandDisplay: currentReceipt.commandDisplay,
        kind: currentReceipt.kind,
        kindConfidence: currentReceipt.kindConfidence,
        executionState: currentReceipt.executionState,
        exitCode: currentReceipt.exitCode,
        evidenceKind: currentReceipt.evidenceKind,
        parser: currentReceipt.parser,
        freshness: currentReceipt.freshness,
        staleReasons: currentReceipt.staleReasons,
        finishedAt: currentReceipt.finishedAt,
      },
    ],
  });
  const backend = new DurableMockBackend({
    runs: [run],
    commands: [olderCommand, currentCommand],
    completion,
    verification,
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const activity = chatActivity(page);
  await expect(activity.getByText("Run completed · Verification passed", { exact: true })).toBeVisible();
  const verificationCard = chatVerification(page);
  await expect(verificationCard.getByText("2 checks", { exact: true })).toBeVisible();
  await expect(
    verificationCard.getByText("pnpm test --coverage", { exact: true }),
  ).toBeVisible();
  await expect(verificationCard.getByText("3 passed", { exact: true })).toBeVisible();

  const openHistory = async () => {
    await chatVerification(page).getByRole("button", { name: "Review verification" }).click();
    const panel = panelVerification(page);
    await expect(panel).toBeVisible();
    const history = panel.locator("summary").filter({ hasText: "Verification history" });
    await expect(history).toContainText("2");
    await history.click();
    const receipts = panel.getByRole("list", { name: "Verification history receipts" });
    await expect(receipts).toContainText("pnpm test --runInBand");
    await expect(receipts).toContainText("pnpm test --coverage");
    await expect(receipts).toContainText("Stale — workspace_changed_since_verification");
    return panel;
  };

  await openHistory();
  await expectNoWcagViolations(page);

  await page.reload();
  await openChatFromSidebar(page);

  const reloadedActivity = chatActivity(page);
  await expect(
    reloadedActivity.getByText("Run completed · Verification passed", { exact: true }),
  ).toBeVisible();
  const reloadedCard = chatVerification(page);
  await expect(reloadedCard.getByText("2 checks", { exact: true })).toBeVisible();
  await expect(
    reloadedCard.getByText("pnpm test --coverage", { exact: true }),
  ).toBeVisible();
  await expect(reloadedCard.getByText("exit 0", { exact: true })).toBeVisible();
  await expect(reloadedCard.getByText("3 passed", { exact: true })).toBeVisible();

  await openHistory();
  await expectNoWcagViolations(page);
});
