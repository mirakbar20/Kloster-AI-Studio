import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RightPanel } from "@/components/layout/right-panel";
import type { ActiveDurableRunState } from "@/hooks/use-active-durable-run";
import type { DurableWorkflowResumeResult } from "@/components/durable/durable-workflow-panel";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import type {
  DurableAgentRun,
  DurableAttentionSummary,
} from "@/types/durable-agent";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => {
  const resumeHandler: {
    current: ((result: DurableWorkflowResumeResult) => void) | null;
  } = { current: null };

  return {
    resumeHandler,
    useActiveDurableRun: vi.fn(),
    invalidateDurableWorkflow: vi.fn(),
    useActiveProject: vi.fn(),
    appendMessage: vi.fn(),
    useStagedChanges: vi.fn(),
    useStagedChange: vi.fn(),
    useApplyStagedChange: vi.fn(),
    useRejectStagedChange: vi.fn(),
  };
});

vi.mock("@/hooks/use-active-durable-run", () => ({
  useActiveDurableRun: mocks.useActiveDurableRun,
}));

vi.mock("@/hooks/use-durable-workflow", () => ({
  invalidateDurableWorkflow: mocks.invalidateDurableWorkflow,
}));

vi.mock("@/hooks/use-projects", () => ({
  useActiveProject: mocks.useActiveProject,
}));

vi.mock("@/hooks/use-staged-changes", () => ({
  useStagedChanges: mocks.useStagedChanges,
  useStagedChange: mocks.useStagedChange,
  useApplyStagedChange: mocks.useApplyStagedChange,
  useRejectStagedChange: mocks.useRejectStagedChange,
}));

vi.mock("@/services/messages", () => ({
  appendMessage: mocks.appendMessage,
}));

vi.mock("@/components/commands/command-panel", () => ({
  CommandPanel: ({ projectId }: { projectId: string }) => (
    <div data-testid="legacy-command-panel">Legacy commands for {projectId}</div>
  ),
}));

vi.mock("@/components/git/git-panel", () => ({
  GitPanel: () => <div data-testid="git-panel" />,
}));

vi.mock("@/components/durable/durable-workflow-panel", () => ({
  DurableWorkflowPanel: (props: {
    chatId: string | null;
    onResumed?: (result: DurableWorkflowResumeResult) => void;
  }) => {
    mocks.resumeHandler.current = props.onResumed ?? null;
    return (
      <div data-testid="durable-workflow-panel">Workflow for {props.chatId ?? "none"}</div>
    );
  },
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

function makeAttention(overrides: Partial<DurableAttentionSummary> = {}): DurableAttentionSummary {
  return {
    chatId: "chat-1",
    runId: "run-1",
    status: "awaiting_approval",
    pendingApprovals: 0,
    pendingExecutions: 0,
    unknownCount: 0,
    interrupted: false,
    updatedAt: 100,
    ...overrides,
  };
}

function makeActiveDurable(
  overrides: Partial<ActiveDurableRunState> = {},
): ActiveDurableRunState {
  return {
    activeRun: null,
    latestRun: null,
    timeline: null,
    attention: [],
    blocking: false,
    pendingApprovals: 0,
    pendingExecutions: 0,
    unknownCount: 0,
    interrupted: false,
    isLoading: false,
    refresh: vi.fn(async () => undefined),
    ...overrides,
  };
}

function makeResumeResult(
  overrides: Partial<DurableWorkflowResumeResult> = {},
): DurableWorkflowResumeResult {
  return {
    run: makeRun({ status: "completed", summary: "Resumed summary" }),
    status: "completed",
    summary: "Resumed summary",
    error: null,
    ...overrides,
  };
}

function resetMocks() {
  mocks.resumeHandler.current = null;
  mocks.useActiveDurableRun.mockReset();
  mocks.useActiveDurableRun.mockReturnValue(makeActiveDurable());
  mocks.invalidateDurableWorkflow.mockReset();
  mocks.invalidateDurableWorkflow.mockResolvedValue(undefined);
  mocks.useActiveProject.mockReset();
  mocks.useActiveProject.mockReturnValue({
    project: {
      id: "project-1",
      name: "Demo project",
      rootPath: "C:\\demo",
      createdAt: 1,
      updatedAt: 1,
      lastOpenedAt: null,
      archived: false,
    },
    projects: [],
    isPending: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  });
  mocks.appendMessage.mockReset();
  mocks.appendMessage.mockResolvedValue({});
  mocks.useStagedChanges.mockReset();
  mocks.useStagedChanges.mockReturnValue({
    data: [],
    isPending: false,
    isError: false,
    error: null,
  });
  mocks.useStagedChange.mockReset();
  mocks.useStagedChange.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
    error: null,
  });
  mocks.useApplyStagedChange.mockReset();
  mocks.useApplyStagedChange.mockReturnValue({
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
    isPending: false,
  });
  mocks.useRejectStagedChange.mockReset();
  mocks.useRejectStagedChange.mockReturnValue({
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
    isPending: false,
  });
}

describe("RightPanel durable awareness", () => {
  beforeEach(() => {
    resetMocks();
    resetUIStoreForTests();
    useUIStore.setState({
      rightPanelOpen: true,
      rightPanelTab: "changes",
      activeChatId: "chat-1",
      activeProjectId: "project-1",
    });
  });

  it("shows a durable review notice instead of the misleading empty state and redirects to Agent", async () => {
    const user = userEvent.setup();
    const run = makeRun({ status: "awaiting_operation_results" });
    mocks.useActiveDurableRun.mockReturnValue(
      makeActiveDurable({
        activeRun: run,
        attention: [
          makeAttention({
            status: "awaiting_operation_results",
            pendingExecutions: 2,
          }),
        ],
        pendingExecutions: 2,
      }),
    );

    renderWithProviders(<RightPanel />);

    const notice = screen.getByRole("region", { name: "Durable agent review" });
    expect(notice).toHaveTextContent("Awaiting operation results");
    expect(notice).toHaveTextContent("Apply the requested change");
    expect(within(notice).getByText("2 operations pending or active")).toBeInTheDocument();
    expect(screen.queryByText("No pending changes")).not.toBeInTheDocument();

    const tabs = screen.getByRole("group", { name: "Workspace panel tabs" });
    expect(
      within(tabs).getByRole("button", { name: /Changes\s*0/ }),
    ).toBeInTheDocument();
    expect(
      within(tabs).getByRole("button", { name: /Commands\s*2/ }),
    ).toBeInTheDocument();
    expect(within(tabs).getByRole("button", { name: /Agent\s*2/ })).toBeInTheDocument();

    await user.click(within(notice).getByRole("button", { name: "Review in Agent" }));

    expect(screen.getByTestId("durable-workflow-panel")).toHaveTextContent(
      "Workflow for chat-1",
    );
    expect(useUIStore.getState().rightPanelTab).toBe("workflow");
  });

  it("keeps legacy changes visible below the durable notice and adds durable approvals to the badge", () => {
    mocks.useStagedChanges.mockReturnValue({
      data: [
        {
          id: "change-1",
          projectId: "project-1",
          chatId: "chat-1",
          agentRunId: null,
          relativePath: "src/main.ts",
          changeKind: "modify",
          status: "pending",
          error: null,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      isPending: false,
      isError: false,
      error: null,
    });
    mocks.useActiveDurableRun.mockReturnValue(
      makeActiveDurable({
        attention: [makeAttention({ pendingApprovals: 1 })],
        pendingApprovals: 1,
      }),
    );

    renderWithProviders(<RightPanel />);

    expect(screen.getByRole("region", { name: "Durable agent review" })).toBeInTheDocument();
    expect(screen.getByText("src/main.ts")).toBeInTheDocument();
    expect(screen.getByText("1 pending change")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Changes\s*2/ }),
    ).toBeInTheDocument();
  });

  it("shows the legacy empty state when there is no durable attention", () => {
    renderWithProviders(<RightPanel />);

    expect(screen.getByText("No pending changes")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Durable agent review" })).not.toBeInTheDocument();
    const tabs = screen.getByRole("group", { name: "Workspace panel tabs" });
    expect(within(tabs).getByRole("button", { name: /Changes\s*0/ })).toBeInTheDocument();
    expect(within(tabs).getByRole("button", { name: /Commands/ })).toBeInTheDocument();
    expect(within(tabs).getByRole("button", { name: /Agent/ })).toBeInTheDocument();
  });

  it("shows durable review above the legacy command panel and redirects to Agent", async () => {
    const user = userEvent.setup();
    useUIStore.setState({ rightPanelTab: "commands" });
    mocks.useActiveDurableRun.mockReturnValue(
      makeActiveDurable({
        activeRun: makeRun({ status: "awaiting_approval" }),
        attention: [makeAttention({ status: "awaiting_approval", pendingApprovals: 2 })],
        pendingApprovals: 2,
      }),
    );

    renderWithProviders(<RightPanel />);

    const notice = screen.getByRole("region", { name: "Durable agent review" });
    expect(notice).toHaveTextContent("Awaiting approval");
    expect(within(notice).getByText("2 approvals pending")).toBeInTheDocument();
    expect(screen.getByTestId("legacy-command-panel")).toHaveTextContent(
      "Legacy commands for project-1",
    );

    await user.click(within(notice).getByRole("button", { name: "Review in Agent" }));
    expect(screen.getByTestId("durable-workflow-panel")).toBeInTheDocument();
  });

  it("shows project-wide attention on the Agent tab while scoping Changes and Commands to the active chat", () => {
    mocks.useActiveDurableRun.mockReturnValue(
      makeActiveDurable({
        attention: [
          makeAttention({
            chatId: "chat-1",
            runId: "run-1",
            pendingApprovals: 1,
          }),
          makeAttention({
            chatId: "chat-2",
            runId: "run-2",
            pendingApprovals: 2,
            unknownCount: 1,
            status: "awaiting_operation_results",
          }),
        ],
        pendingApprovals: 1,
      }),
    );

    renderWithProviders(<RightPanel />);

    const tabs = screen.getByRole("group", { name: "Workspace panel tabs" });
    expect(within(tabs).getByRole("button", { name: /Agent\s*4/ })).toBeInTheDocument();
    expect(
      within(tabs).getByRole("button", { name: /Changes\s*1/ }),
    ).toBeInTheDocument();
    expect(
      within(tabs).getByRole("button", { name: /Commands\s*1/ }),
    ).toBeInTheDocument();
    const notice = screen.getByRole("region", { name: "Durable agent review" });
    expect(within(notice).getByText("1 approval pending")).toBeInTheDocument();
    expect(within(notice).queryByText("2 approvals pending")).not.toBeInTheDocument();
  });

  it("appends completed resume summaries and invalidates durable workflow state", async () => {
    useUIStore.setState({ rightPanelTab: "workflow" });
    renderWithProviders(<RightPanel />);

    expect(mocks.resumeHandler.current).not.toBeNull();

    await act(async () => {
      mocks.resumeHandler.current?.(makeResumeResult());
    });

    await waitFor(() => {
      expect(mocks.appendMessage).toHaveBeenCalledWith({
        chatId: "chat-1",
        role: "assistant",
        content: "Resumed summary",
        provider: "openai-compatible",
        modelId: "test-model",
        status: "complete",
        attachments: [],
      });
    });
    await waitFor(() => {
      expect(mocks.invalidateDurableWorkflow).toHaveBeenCalledWith(
        expect.objectContaining({ invalidateQueries: expect.any(Function) }),
        { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      );
    });
  });

  it("invalidates durable workflow state for non-completed resume results without appending a summary", async () => {
    useUIStore.setState({ rightPanelTab: "workflow" });
    renderWithProviders(<RightPanel />);

    await act(async () => {
      mocks.resumeHandler.current?.(
        makeResumeResult({ status: "paused", summary: null, error: null }),
      );
    });

    await waitFor(() => {
      expect(mocks.invalidateDurableWorkflow).toHaveBeenCalledWith(
        expect.objectContaining({ invalidateQueries: expect.any(Function) }),
        { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      );
    });
    expect(mocks.appendMessage).not.toHaveBeenCalled();
  });
});
