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
  await expect(page.getByRole("heading", { name: "Durable agent chat", level: 1 })).toBeVisible();
}

async function expectNoWcagViolations(page: Page) {
  // A panel that is still fading in has less contrast than the one the user reads.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.playState !== "running" ||
          animation.effect?.getTiming().iterations === Infinity,
      ),
  );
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
  return page.getByRole("region", { name: "Task progress" });
}

function decisions(page: Page) {
  return chatActivity(page).getByRole("list", { name: "Changes and commands" });
}

/** On a wide window the open change or command stands beside the conversation. */
function review(page: Page, name: "Review the change" | "Review the command") {
  return page.getByRole("region", { name });
}

function chatVerification(page: Page) {
  return chatActivity(page).getByRole("region", { name: "Checks" });
}

function panelVerification(page: Page) {
  return page
    .getByRole("complementary", { name: "Side panel" })
    .getByRole("region", { name: "Checks", exact: true });
}

test("a waiting run shows its decision in the conversation and its plan in Details across reload", async ({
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

  const activity = page.getByRole("region", { name: "Task progress" });
  await expect(activity).toBeVisible();
  await expect(activity.getByRole("status")).toHaveText("Waiting for your decision");
  await expect(activity.getByText("1 step done, 5 more possible.")).toBeVisible();
  await expect(
    review(page, "Review the change").getByRole("button", { name: "Approve change" }),
  ).toBeInViewport();
  await expect(activity.getByRole("list", { name: "Plan" })).toHaveCount(0);
  await expectNoWcagViolations(page);

  await activity.getByRole("button", { name: "Details" }).click();
  await expect(activity.getByRole("list", { name: "Plan" })).toContainText("Inspect src/main.ts");
  await expect(activity.getByRole("list", { name: "Plan" })).toContainText("Edit src/main.ts");
  await expect(activity.getByRole("list", { name: "What happened" })).toContainText(
    "Change src/main.ts",
  );
  await expectNoWcagViolations(page);

  await page.reload();
  await openChatFromSidebar(page);
  await expect(activity.getByRole("status")).toHaveText("Waiting for your decision");
  await expect(page.getByRole("complementary", { name: "Side panel" })).not.toBeInViewport();

  await activity.getByRole("button", { name: "Details" }).click();
  await activity.getByRole("button", { name: "Open the task panel" }).click();
  await expect(page.getByRole("region", { name: "Changes to files" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Changes\s*1/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Task\s*1/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Task\s*1/ })).toHaveAttribute(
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

  const activity = page.getByRole("region", { name: "Task progress" });
  await expect(activity.getByRole("status")).toHaveText("Waiting for the model");
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  const cancel = activity.getByRole("button", { name: "Stop the task" });
  await expect(cancel).toBeVisible();
  expect(backend.callsFor("cancel_agent_run")).toHaveLength(0);

  await cancel.click();

  await expect(activity.getByText("Task stopped", { exact: true })).toBeVisible();
  expect(backend.callsFor("cancel_agent_run")).toHaveLength(1);
  expect(backend.callsFor("cancel_agent_run")[0]?.args).toMatchObject({
    runId: "run-1",
    expectedRunVersion: 2,
  });
});

test("a change approved earlier can be applied from Chat without approving it again", async ({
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

  await expect(chatActivity(page).getByRole("status")).toHaveText("Approved, not done yet");
  const change = review(page, "Review the change");
  await expect(change.getByRole("button", { name: "Write to file" })).toBeVisible();
  await expect(change.getByRole("button", { name: "Approve change" })).toHaveCount(0);
  expect(backend.callsFor("execute_durable_operation")).toHaveLength(0);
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
  const summary = commands.getByRole("group", { name: "Test results" });
  await expect(summary).toBeVisible();
  await expect(summary).toContainText("3 passed");
  await expect(commands.getByLabel("Output")).toContainText("Tests  3 passed (3)");
});

test("file change is approved, applied, and continued from the conversation", async ({ page }) => {
  const summary = "Added the check to the login form.";
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 4 })],
    operations: [makeOperation({ runVersion: 4 })],
    operationExtras: {
      "op-1": { baseContent: "const before = true;\n", proposedContent: "const after = true;\n" },
    },
    messages: [makeUserMessage()],
    resumeSummary: summary,
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const card = review(page, "Review the change");
  await expect(card.getByText("const after = true;")).toBeVisible();
  await expect(card.getByText("const before = true;")).toBeVisible();

  const approve = card.getByRole("button", { name: "Approve change" });
  await approve.hover();
  await page.mouse.down({ clickCount: 1 });
  await page.mouse.up({ clickCount: 1 });
  const apply = card.getByRole("button", { name: "Write to file" });
  await expect(apply).toBeEnabled();
  await expect(decisions(page).getByRole("button", { name: /src\/main\.ts/ })).toBeFocused();

  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await expect(apply).toBeEnabled();
  expect(backend.callsFor("approve_durable_operation")).toHaveLength(1);
  expect(backend.callsFor("execute_durable_operation")).toHaveLength(0);

  await apply.click();
  await expect(decisions(page).getByText("Written", { exact: true })).toBeVisible();
  expect(backend.callsFor("execute_durable_operation")).toHaveLength(1);
  expect(backend.callsFor("resume_agent_run")).toHaveLength(0);

  await chatActivity(page).getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("article").filter({ hasText: summary })).toHaveCount(1);
  expect(backend.callsFor("resume_agent_run")).toHaveLength(1);
  expect(backend.callsFor("append_message")).toHaveLength(1);
  await expectNoWcagViolations(page);
});

test("command is approved and run from the conversation with the exact command in view", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 4 })],
    commands: [makeCommand({ runVersion: 4 })],
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  const card = review(page, "Review the command");
  await expect(card.getByText(/can reach files and the network outside the project/)).toBeVisible();
  await expect(card.getByText(/shown in full/)).toBeVisible();
  await expectNoWcagViolations(page);

  await card.getByRole("button", { name: "Approve command" }).click();
  await expect(card.getByRole("button", { name: "Run command" })).toBeEnabled();
  expect(backend.callsFor("execute_durable_command")).toHaveLength(0);

  await card.getByRole("button", { name: "Run command" }).click();
  await expect(decisions(page).getByText("Finished, code 0")).toBeVisible();
  expect(backend.callsFor("execute_durable_command")).toHaveLength(1);
});

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`a run at its limit says what continuing allows at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const run = makeRun({
      status: "interrupted",
      error: "The task used its limit of 6 steps without finishing.",
      errorCode: "step_limit_reached",
      stepsUsed: 6,
      toolCallsUsed: 14,
    });
    const backend = new DurableMockBackend({ runs: [run], messages: [makeUserMessage()] });

    await openDurableWorkspace(page, backend, { rightPanelOpen: false });
    await page
      .getByRole("region", { name: "Waiting for you" })
      .getByRole("button", { name: /Durable agent chat/ })
      .click();

    const activity = chatActivity(page);
    await expect(
      activity.getByText("Stopped after the allowed number of steps", { exact: true }),
    ).toBeVisible();
    await expect(
      activity.getByText(
        "The task used its 6 steps. Continue allows up to 25 more steps and 100 more actions.",
      ),
    ).toBeVisible();
    await expect(activity.getByText(/step_limit_reached/)).toHaveCount(0);
    await expect(activity.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
    await expectNoWcagViolations(page);
  });
}

test("an answer that hit its length limit offers to continue", async ({ page }) => {
  const backend = new DurableMockBackend({
    runs: [],
    messages: [
      makeUserMessage(),
      makeUserMessage({
        id: "message-truncated",
        role: "assistant",
        content: "The first half of a long answer",
        provider: "openai-compatible",
        modelId: "gpt-e2e-model",
        status: "truncated",
      }),
    ],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await openChatFromSidebar(page);

  await expect(page.getByText("Not finished", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue the answer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expectNoWcagViolations(page);
});

test("the decision stays reachable on a phone-sized window", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const backend = new DurableMockBackend({
    runs: [makeRun({ status: "awaiting_approval", runVersion: 4 })],
    operations: [makeOperation({ runVersion: 4 })],
    messages: [makeUserMessage()],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await page
    .getByRole("region", { name: "Waiting for you" })
    .getByRole("button", { name: "Review Durable agent chat" })
    .click();

  await expect(decisions(page).getByRole("button", { name: "Approve change" })).toBeInViewport();
  await expect(decisions(page).getByRole("button", { name: "Reject" })).toBeInViewport();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await expectNoWcagViolations(page);
});

test("Home mode selection survives into Chat and New task starts a fresh draft", async ({
  page,
}) => {
  const backend = new DurableMockBackend({
    runs: [],
    messages: [makeUserMessage({ content: "Existing conversation message" })],
  });

  await openDurableWorkspace(page, backend, { rightPanelOpen: false });
  await expect(page.getByRole("heading", { level: 1, name: /^New task in / })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Task text" })).toBeFocused();
  await expect(page.getByRole("region", { name: "Waiting for you" })).toHaveCount(0);
  await expectNoWcagViolations(page);

  await page.getByRole("button", { name: /^How to work/ }).click();
  await page.getByRole("menuitemradio", { name: /^Edit/ }).click();
  await page
    .getByRole("region", { name: "Recent tasks" })
    .getByRole("button", { name: /Durable agent chat/ })
    .click();

  await expect(page.getByText("Existing conversation message")).toBeVisible();
  await expect(page.getByRole("button", { name: "How to work: Edit" })).toBeVisible();

  const sidebar = page.getByRole("complementary", { name: "Primary navigation" });
  await sidebar.getByRole("button", { name: /New task/ }).click();
  await expect(page.getByRole("textbox", { name: "Task text" })).toHaveValue("");
  await expect(page.getByText("Existing conversation message")).toHaveCount(0);
});

test("a task written on Home starts one new chat and is sent once", async ({ page }) => {
  const answer = "The login form is in src/login.ts.";
  const backend = new DurableMockBackend({
    runs: [],
    messages: [makeUserMessage({ content: "Existing conversation message" })],
    resumeSummary: answer,
  });

  await openDurableWorkspace(page, backend, {
    composerMode: "ask",
    selectedModel: { provider: "openai", model: "mock-model", displayName: "Mock model" },
  });

  await page.getByRole("textbox", { name: "Task text" }).fill("Where is the login form?");
  await page.keyboard.press("Enter");

  const conversation = page.getByRole("region", { name: "Conversation" });
  await expect(conversation.getByText(answer)).toBeVisible();
  await expect(conversation.getByText("Where is the login form?")).toHaveCount(1);
  await expect(conversation.getByText("Existing conversation message")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Task text" })).toHaveValue("");

  expect(backend.callsFor("create_chat")).toHaveLength(1);
  expect(backend.callsFor("stream_completion")).toHaveLength(1);
  expect(backend.callsFor("append_message").map((call) => call.args)).toMatchObject([
    { chatId: "chat-2", role: "user", content: "Where is the login form?" },
    { chatId: "chat-2", role: "assistant", content: answer },
  ]);
});

test("an answer goes on while the person is in Settings or works on another task", async ({
  page,
}) => {
  const answer = "The login form is in src/login.ts.";
  const backend = new DurableMockBackend({ runs: [], messages: [], resumeSummary: answer });
  let letAnswer = () => {};
  backend.beforeAnswer = new Promise((resolve) => {
    letAnswer = resolve;
  });

  await openDurableWorkspace(page, backend, {
    composerMode: "ask",
    selectedModel: { provider: "openai", model: "mock-model", displayName: "Mock model" },
  });
  await page.getByRole("textbox", { name: "Task text" }).fill("Where is the login form?");
  await page.keyboard.press("Enter");
  await expect.poll(() => backend.callsFor("stream_completion").length).toBe(1);

  const sidebar = page.getByRole("complementary", { name: "Primary navigation" });
  await expect(sidebar.getByRole("button", { name: /New chat.*Working/ })).toBeVisible();
  await sidebar.getByRole("button", { name: /Durable agent chat/ }).click();
  const text = page.getByRole("textbox", { name: "Task text" });
  await text.fill("Then add a test");
  await expect(page.getByRole("button", { name: "Send" })).toBeEnabled();
  await expectNoWcagViolations(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();

  letAnswer();
  await expect.poll(() => backend.callsFor("append_message").length).toBe(2);
  expect(backend.callsFor("append_message")[1].args).toMatchObject({
    chatId: "chat-2",
    role: "assistant",
    content: answer,
  });
  expect(backend.callsFor("cancel_stream")).toHaveLength(0);

  await openChatFromSidebar(page);
  await expect(text).toHaveValue("Then add a test");
  await page.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => backend.callsFor("stream_completion").length).toBe(2);
});

test("a conversation is saved to a file from its header", async ({ page }) => {
  const backend = new DurableMockBackend({ runs: [], messages: [makeUserMessage()] });
  await openDurableWorkspace(page, backend);
  await openChatFromSidebar(page);
  await page.getByRole("button", { name: "Save the conversation to a file" }).click();
  await expect
    .poll(() => backend.callsFor("export_chat").map((call) => call.args))
    .toEqual([{ chatId: "chat-1" }]);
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
  const badge = activity.getByText("Task finished, not checked", { exact: true });
  await expect(badge).toBeVisible();
  await expect(badge).not.toHaveClass(/text-success/);
  await activity.getByRole("button", { name: "Details" }).click();
  await expect(activity.getByText("What the model says it did", { exact: true })).toBeVisible();
  await expect(
    activity.getByText("This is the model's own account. Nothing here confirms it."),
  ).toBeVisible();
  await expect(activity.getByText(modelSummary)).toBeVisible();
  await expect(activity.getByRole("heading", { name: "Plan" })).toHaveCount(0);
  await expect(activity.getByText(/checks passed/)).toHaveCount(0);

  await expect(page.getByRole("button", { name: "Add file", exact: true })).toBeEnabled();
  await expect(page.getByText(/^Finish or stop the task above/)).toHaveCount(0);

  const verification = chatVerification(page);
  await expect(verification.getByText("Not checked", { exact: true })).toBeVisible();
  await expect(verification.getByText("No test or build confirms the result.")).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);
  await expectNoWcagViolations(page);

  await verification.getByRole("button", { name: "See the checks" }).click();
  const panel = panelVerification(page);
  await expect(panel).toBeVisible();
  const assessment = panel.getByRole("group", { name: "Task finished, not checked" });
  await expect(assessment.getByText("What the model says it did")).toBeVisible();
  await expect(assessment.getByText(modelSummary)).toBeVisible();
  await expect(
    panel.getByRole("region", { name: "Latest check" }).getByText("No check has been run yet."),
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
  await expect(activity.getByText("Task finished, not checked", { exact: true })).toBeVisible();
  await expect(activity.getByText("Task finished, checks passed")).toHaveCount(0);

  const verification = chatVerification(page);
  await expect(verification.getByText("Not confirmed", { exact: true })).toBeVisible();
  await expect(verification.getByText("ls -la")).toBeVisible();
  await expect(verification.getByText("Done, code 0", { exact: true })).toBeVisible();
  await expect(verification.getByText("No check that passed confirms this task.")).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);

  await verification.getByRole("button", { name: "See the checks" }).click();
  await expect(
    panelVerification(page).getByRole("group", { name: "Task finished, not checked" }),
  ).toBeVisible();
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
  const badge = activity.getByText("Task finished, checks passed", { exact: true });
  await expect(badge).toBeVisible();

  const verification = chatVerification(page);
  const passed = verification.getByText("Passed", { exact: true });
  await expect(passed).toBeVisible();
  await expect(passed).toHaveClass(/text-success/);
  await expect(verification.getByText("1 check", { exact: true })).toBeVisible();
  await expect(verification.getByText("pnpm test", { exact: true })).toBeVisible();
  await expect(verification.getByText("Done, code 0", { exact: true })).toBeVisible();
  await expect(verification.getByText("3 passed", { exact: true })).toBeVisible();
  await expect(verification.getByText("Only what these checks cover is confirmed.")).toBeVisible();
  await expectNoWcagViolations(page);

  await verification.getByRole("button", { name: "See the checks" }).click();
  const panel = panelVerification(page);
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("group", { name: "Task finished, checks passed" })).toBeVisible();
  await expect(panel.getByText("Passed", { exact: true })).toBeVisible();
  const current = panel.getByRole("region", { name: "Latest check" });
  await expect(current.getByText("Done, code 0", { exact: true })).toBeVisible();
  const historySummary = panel.locator("summary").filter({ hasText: /^All checks/ });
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
  await expect(activity.getByText("Task finished, checked in part", { exact: true })).toBeVisible();
  await expect(activity.getByText("Task finished, checks passed")).toHaveCount(0);
  await activity.getByRole("button", { name: "Details" }).click();
  await expect(activity.getByText("What the model says it did", { exact: true })).toBeVisible();
  await expect(activity.getByText("All tests passed.")).toBeVisible();

  const verification = chatVerification(page);
  await expect(verification.getByText("Failed", { exact: true }).first()).toBeVisible();
  await expect(verification.getByText("Failed, code 1", { exact: true })).toBeVisible();
  await expect(verification.getByText("1 failed", { exact: true })).toBeVisible();
  await expect(verification.getByText("auth rejects expired token")).toBeVisible();
  await expect(verification.locator("p").filter({ hasText: "Last lines:" })).toContainText(
    "FAIL src/auth.test.ts",
  );
  await expect(verification.getByText("At least one check failed.")).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);
  await expectNoWcagViolations(page);

  await verification.getByRole("button", { name: "See the failed check" }).click();
  const panel = panelVerification(page);
  await expect(panel).toBeVisible();
  const current = panel.getByRole("region", { name: "Latest check" });
  await expect(current.getByText("Failed, code 1", { exact: true })).toBeVisible();
  await expect(current.getByText("auth rejects expired token")).toBeVisible();
  await expect(current.getByLabel("End of the errors")).toContainText("FAIL src/auth.test.ts");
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
  await expect(activity.getByText("Task finished, checked in part", { exact: true })).toBeVisible();
  await expect(activity.getByText("Task finished, checks passed")).toHaveCount(0);
  await expect(activity.getByText("Passed", { exact: true })).toHaveCount(0);

  const verification = chatVerification(page);
  await expect(verification.getByText("Not confirmed", { exact: true })).toBeVisible();
  await expect(verification.getByText("Part of the output was cut off.")).toBeVisible();
  await expect(verification.getByText(/these numbers may be incomplete/)).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);

  await verification.getByRole("button", { name: "See the checks" }).click();
  const panel = panelVerification(page);
  const current = panel.getByRole("region", { name: "Latest check" });
  await expect(current.getByText("Part of the output was cut off.", { exact: true })).toBeVisible();
  await expect(current.getByText(/these numbers may be incomplete/)).toBeVisible();
  await expectNoWcagViolations(page);
});

test("a command that ran out of time is told apart from one that failed", async ({ page }) => {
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
  await expect(activity.getByText("Task finished, checked in part", { exact: true })).toBeVisible();
  await expect(verification.getByText("Checked in part", { exact: true })).toBeVisible();
  await expect(verification.getByText("Ran out of time", { exact: true })).toBeVisible();
  await expect(verification.getByText(/code \d+$/)).toHaveCount(0);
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
  await expect(reloadedVerification.getByText("Failed, code 7", { exact: true })).toBeVisible();
  await expect(reloadedVerification.getByText(/out of time/)).toHaveCount(0);
  await expect(reloadedVerification.locator("p").filter({ hasText: "Last lines:" })).toContainText(
    "exit 7",
  );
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
  await expect(activity.getByText("Task finished, checked in part", { exact: true })).toBeVisible();
  await expect(verification.getByText(/It was cancelled/)).toBeVisible();
  await expect(verification.getByText("Checked in part", { exact: true })).toBeVisible();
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
  backend.setCompletion(
    makeCompletion(run, { kind: "unverified", reportedSummary: run.summary ?? "" }),
  );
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
  await expect(activity.getByText("Task finished, not checked", { exact: true })).toBeVisible();
  await expect(verification.getByText("Not confirmed", { exact: true })).toBeVisible();
  await expect(verification.getByText("Result unknown")).toBeVisible();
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
  await expect(verification.getByText("Not confirmed", { exact: true })).toBeVisible();
  await expect(verification.getByText(/The result was recorded by you/)).toBeVisible();
  await expect(verification.getByText("Passed", { exact: true })).toHaveCount(0);
  await expect(verification.getByText("The check is out of date. Run it again.")).toHaveCount(0);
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
  await expect(activity.getByText("Task finished, checks passed", { exact: true })).toBeVisible();
  await expect(chatVerification(page).getByText("Passed", { exact: true })).toBeVisible();

  backend.patchRun("run-1", { workspaceFingerprint: "fp-workspace-2" });
  await page.reload();
  await openChatFromSidebar(page);

  await expect(activity.getByText("Task finished, checked in part", { exact: true })).toBeVisible();
  const staleVerification = chatVerification(page);
  await expect(staleVerification.getByText("Out of date", { exact: true })).toBeVisible();
  await expect(
    staleVerification.getByText("The check is out of date. Run it again."),
  ).toBeVisible();
  await expect(staleVerification.getByText("Files changed after the check")).toBeVisible();
  await expect(staleVerification.getByText("Passed", { exact: true })).toHaveCount(0);
  await expectNoWcagViolations(page);

  backend.setCommandReceipt("cmd-1", {
    fingerprintAfter: "fp-workspace-2",
    parser: makeParser(),
  });
  await page.reload();
  await openChatFromSidebar(page);

  await expect(activity.getByText("Task finished, checks passed", { exact: true })).toBeVisible();
  const freshVerification = chatVerification(page);
  await expect(freshVerification.getByText("Passed", { exact: true })).toBeVisible();
  await expect(freshVerification.getByText("The check is out of date. Run it again.")).toHaveCount(
    0,
  );
  await expect(freshVerification.getByText("Files changed after the check")).toHaveCount(0);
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
  await expect(activity.getByText("Task finished, checks passed", { exact: true })).toBeVisible();
  const verificationCard = chatVerification(page);
  await expect(verificationCard.getByText("2 checks", { exact: true })).toBeVisible();
  await expect(verificationCard.getByText("pnpm test --coverage", { exact: true })).toBeVisible();
  await expect(verificationCard.getByText("3 passed", { exact: true })).toBeVisible();

  const openHistory = async () => {
    await chatVerification(page).getByRole("button", { name: "See the checks" }).click();
    const panel = panelVerification(page);
    await expect(panel).toBeVisible();
    const history = panel.locator("summary").filter({ hasText: /^All checks/ });
    await expect(history).toContainText("2");
    await history.click();
    const receipts = panel.getByRole("list", { name: "All checks" });
    await expect(receipts).toContainText("pnpm test --runInBand");
    await expect(receipts).toContainText("pnpm test --coverage");
    await expect(receipts).toContainText("out of date");
    return panel;
  };

  await openHistory();
  await expectNoWcagViolations(page);

  await page.reload();
  await openChatFromSidebar(page);

  const reloadedActivity = chatActivity(page);
  await expect(
    reloadedActivity.getByText("Task finished, checks passed", { exact: true }),
  ).toBeVisible();
  const reloadedCard = chatVerification(page);
  await expect(reloadedCard.getByText("2 checks", { exact: true })).toBeVisible();
  await expect(reloadedCard.getByText("pnpm test --coverage", { exact: true })).toBeVisible();
  await expect(reloadedCard.getByText("Done, code 0", { exact: true })).toBeVisible();
  await expect(reloadedCard.getByText("3 passed", { exact: true })).toBeVisible();

  await openHistory();
  await expectNoWcagViolations(page);
});
