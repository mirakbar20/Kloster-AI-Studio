import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DurableRunActivity } from "@/components/durable/durable-run-activity";
import { renderWithProviders } from "@/test/utils";
import type {
  DurableAgentRun,
  DurableCommandDetail,
  DurableCommandSummary,
  DurableOperationDetail,
  DurableOperationSummary,
} from "@/types/durable-agent";

const mocks = vi.hoisted(() => ({
  listDurableOperations: vi.fn(),
  listDurableCommands: vi.fn(),
  getDurableOperation: vi.fn(),
  approveDurableOperation: vi.fn(),
  rejectDurableOperation: vi.fn(),
  cancelDurableOperation: vi.fn(),
  executeDurableOperation: vi.fn(),
  undoDurableOperation: vi.fn(),
  reconcileUnknownFileOperation: vi.fn(),
  approveDurableCommand: vi.fn(),
  rejectDurableCommand: vi.fn(),
  cancelDurableCommand: vi.fn(),
  executeDurableCommand: vi.fn(),
}));

vi.mock("@/services/durable-agent", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/durable-agent")>()),
  ...mocks,
}));

vi.mock("@/services/tauri", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/tauri")>()),
  isDesktopRuntime: () => true,
}));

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

let operations: DurableOperationSummary[] = [];
let commands: DurableCommandSummary[] = [];

function updateOperation(id: string, change: Partial<DurableOperationSummary>) {
  operations = operations.map((operation) =>
    operation.id === id ? { ...operation, ...change } : operation,
  );
  return makeOperationDetail(operations.find((item) => item.id === id) as DurableOperationSummary);
}

function updateCommand(id: string, change: Partial<DurableCommandSummary>) {
  commands = commands.map((command) => (command.id === id ? { ...command, ...change } : command));
  return makeCommandDetail(commands.find((item) => item.id === id) as DurableCommandSummary);
}

function renderRun(overrides: Partial<DurableAgentRun> = {}) {
  const onOpenWorkflow = vi.fn();
  const onContinue = vi.fn();
  renderWithProviders(
    <DurableRunActivity
      run={makeRun({ status: "awaiting_approval", ...overrides })}
      onOpenWorkflow={onOpenWorkflow}
      onContinue={onContinue}
    />,
  );
  return { onOpenWorkflow, onContinue };
}

describe("RunDecisions", () => {
  beforeEach(() => {
    operations = [];
    commands = [];
    for (const mock of Object.values(mocks)) {
      mock.mockReset();
    }
    mocks.listDurableOperations.mockImplementation(async () => operations);
    mocks.listDurableCommands.mockImplementation(async () => commands);
    mocks.getDurableOperation.mockImplementation(async (id: string) => updateOperation(id, {}));
  });

  it("approves and applies a file change as two separate steps next to its diff", async () => {
    const user = userEvent.setup({ delay: null });
    operations = [makeOperation({ relativePath: "src/auth.ts", runVersion: 4 })];
    mocks.approveDurableOperation.mockImplementation(async (id: string) =>
      updateOperation(id, { decisionState: "approved", runVersion: 5 }),
    );
    mocks.executeDurableOperation.mockImplementation(async (id: string) => ({
      operation: updateOperation(id, { executionState: "succeeded", runVersion: 6 }),
      applied: true,
      outcome: "succeeded",
      message: null,
    }));
    renderRun();

    const card = await screen.findByRole("list", { name: "Changes and commands" });
    const row = within(card).getByRole("button", { name: /src\/auth\.ts/ });
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(row).toHaveTextContent("Needs your decision");
    expect(
      await within(card).findByRole("group", { name: "Change preview: src/auth.ts" }),
    ).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Reject" })).toBeEnabled();
    expect(within(card).queryByRole("button", { name: "Write to file" })).not.toBeInTheDocument();

    fireEvent.click(within(card).getByRole("button", { name: "Approve change" }));

    const apply = await within(card).findByRole("button", { name: "Write to file" });
    expect(mocks.approveDurableOperation).toHaveBeenCalledWith("op-1", 4);
    expect(mocks.executeDurableOperation).not.toHaveBeenCalled();
    expect(row).toHaveTextContent("Approved, not written");
    expect(row).toHaveFocus();
    expect(within(card).getByText("Approved. The file has not changed yet.")).toBeVisible();

    fireEvent.click(apply, { detail: 2 });
    expect(mocks.executeDurableOperation).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(apply).toBeEnabled();
    });
    fireEvent.click(apply, { detail: 1 });

    await waitFor(() => {
      expect(row).toHaveTextContent("Written");
    });
    expect(mocks.executeDurableOperation).toHaveBeenCalledTimes(1);
    expect(mocks.executeDurableOperation).toHaveBeenCalledWith("op-1", 5);
    expect(row).toHaveAttribute("aria-expanded", "false");

    await user.click(row);
    expect(within(card).queryByRole("button", { name: /Approve|Write/ })).not.toBeInTheDocument();
  });

  it("takes a written change back once the task has ended", async () => {
    const user = userEvent.setup({ delay: null });
    operations = [makeOperation({ decisionState: "approved", executionState: "succeeded" })];
    mocks.undoDurableOperation.mockImplementation(async (id: string) =>
      updateOperation(id, { undoneAt: 300 }),
    );
    renderRun({ status: "completed" });

    const row = await screen.findByRole("button", { name: /src\/main\.ts/ });
    expect(screen.queryByRole("button", { name: /Undo all/ })).not.toBeInTheDocument();
    await user.click(row);
    const undo = await screen.findByRole("button", { name: "Undo this change" });
    await waitFor(() => expect(undo).toBeEnabled());
    await user.click(undo);

    await waitFor(() => expect(row).toHaveTextContent("Undone"));
    expect(mocks.undoDurableOperation).toHaveBeenCalledExactlyOnceWith("op-1");
    expect(screen.queryByRole("button", { name: "Undo this change" })).not.toBeInTheDocument();
  });

  it("offers no undo while the task can still go on", async () => {
    operations = [makeOperation({ decisionState: "approved", executionState: "succeeded" })];
    renderRun({ status: "interrupted" });

    await userEvent.click(await screen.findByRole("button", { name: /src\/main\.ts/ }));
    await screen.findByRole("group", { name: "Change preview: src/main.ts" });
    expect(screen.queryByRole("button", { name: /Undo/ })).not.toBeInTheDocument();
  });

  it("undoes every change, the newest first, and names the file it had to leave", async () => {
    const applied = { decisionState: "approved", executionState: "succeeded" } as const;
    operations = [
      makeOperation({ id: "op-1", relativePath: "src/one.ts", finishedAt: 1, ...applied }),
      makeOperation({ id: "op-2", relativePath: "src/two.ts", finishedAt: 2, ...applied }),
      makeOperation({ id: "op-3", relativePath: "src/three.ts", finishedAt: 3, ...applied }),
    ];
    mocks.undoDurableOperation.mockImplementation(async (id: string) => {
      if (id === "op-2") {
        throw Object.assign(new Error("changed"), { code: "file_changed_since" });
      }
      return updateOperation(id, { undoneAt: 300 });
    });
    renderRun({ status: "completed" });

    await userEvent.click(await screen.findByRole("button", { name: "Undo all 3 changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "src/two.ts: The file was changed after the task, so it was left as it is.",
    );
    expect(mocks.undoDurableOperation.mock.calls.map(([id]) => id)).toEqual([
      "op-3",
      "op-2",
      "op-1",
    ]);
    expect(screen.getByRole("button", { name: /src\/one\.ts/ })).toHaveTextContent("Undone");
    expect(screen.getByRole("button", { name: /src\/two\.ts/ })).toHaveTextContent("Written");
  });

  it("keeps approval off until the change can be seen, but still lets the user reject", async () => {
    operations = [makeOperation()];
    mocks.getDurableOperation.mockRejectedValue(new Error("Preview unavailable"));
    mocks.rejectDurableOperation.mockImplementation(async (id: string) =>
      updateOperation(id, { decisionState: "rejected", executionState: "not_required" }),
    );
    renderRun();

    expect(await screen.findByRole("alert")).toHaveTextContent("Preview unavailable");
    expect(screen.getByRole("button", { name: "Approve change" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /src\// })).toHaveTextContent("Rejected");
    });
    expect(mocks.executeDurableOperation).not.toHaveBeenCalled();
  });

  it("opens the next item that needs the user once one is settled", async () => {
    operations = [
      makeOperation({ id: "op-1", relativePath: "src/one.ts", createdAt: 1 }),
      makeOperation({ id: "op-2", relativePath: "src/two.ts", createdAt: 2 }),
    ];
    mocks.rejectDurableOperation.mockImplementation(async (id: string) =>
      updateOperation(id, { decisionState: "rejected", executionState: "not_required" }),
    );
    renderRun();

    const first = await screen.findByRole("button", { name: /src\/one\.ts/ });
    const second = screen.getByRole("button", { name: /src\/two\.ts/ });
    expect(first).toHaveAttribute("aria-expanded", "true");
    expect(second).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(screen.getByRole("button", { name: "Reject" }));

    await waitFor(() => {
      expect(second).toHaveAttribute("aria-expanded", "true");
    });
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(first).toHaveTextContent("Rejected");
  });

  it("shows the exact command and runs it only after a second, separate step", async () => {
    commands = [makeCommand({ program: "pnpm", arguments: ["test"], displayCommand: "pnpm test" })];
    mocks.approveDurableCommand.mockImplementation(async (id: string) =>
      updateCommand(id, { decisionState: "approved", runVersion: 5 }),
    );
    mocks.executeDurableCommand.mockImplementation(async (id: string) =>
      updateCommand(id, { executionState: "succeeded", exitCode: 0 }),
    );
    renderRun();

    const approve = await screen.findByRole("button", { name: "Approve command" });
    expect(screen.getByText(/1 argument/)).toBeInTheDocument();
    expect(
      screen.getByText(/can reach files and the network outside the project/),
    ).toBeInTheDocument();
    fireEvent.click(approve);

    const runButton = await screen.findByRole("button", { name: "Run command" });
    expect(mocks.executeDurableCommand).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(runButton).toBeEnabled();
    });
    fireEvent.click(runButton);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /pnpm test/ })).toHaveTextContent(
        "Finished, code 0",
      );
    });
    expect(mocks.executeDurableCommand).toHaveBeenCalledTimes(1);
  });

  it("shows a refused action in place and leaves the item undecided", async () => {
    operations = [makeOperation()];
    mocks.approveDurableOperation.mockRejectedValue(new Error("The run changed"));
    renderRun();

    const approve = await screen.findByRole("button", { name: "Approve change" });
    await waitFor(() => {
      expect(approve).toBeEnabled();
    });
    fireEvent.click(approve);

    expect(await screen.findByRole("alert")).toHaveTextContent("The run changed");
    expect(screen.getByRole("button", { name: "Approve change" })).toBeEnabled();
  });

  it("sends unknown command outcomes to the task panel instead of guessing", async () => {
    commands = [makeCommand({ decisionState: "approved", executionState: "unknown" })];
    const { onOpenWorkflow } = renderRun({ status: "awaiting_operation_results" });

    fireEvent.click(await screen.findByRole("button", { name: "Record what happened" }));

    expect(onOpenWorkflow).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Continue" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("One result is unknown");
  });

  it("offers no approval on a run that has already ended", async () => {
    operations = [makeOperation()];
    renderRun({ status: "cancelled" });

    expect(await screen.findByRole("button", { name: "Reject" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve change" })).not.toBeInTheDocument();
  });

  it("folds a long list of finished items and still shows what needs the user", async () => {
    operations = [
      ...Array.from({ length: 4 }, (_, index) =>
        makeOperation({
          id: `done-${index}`,
          relativePath: `src/done-${index}.ts`,
          decisionState: "approved",
          executionState: "succeeded",
        }),
      ),
      makeOperation({ id: "open", relativePath: "src/open.ts" }),
    ];
    renderRun();

    expect(await screen.findByRole("button", { name: /src\/open\.ts/ })).toBeInTheDocument();
    expect(screen.queryByText("src/done-0.ts")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show 4 finished changes and commands" }));
    expect(screen.getByText("src/done-0.ts")).toBeInTheDocument();
  });
});
