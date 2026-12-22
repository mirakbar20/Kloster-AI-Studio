import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AiEvent, StreamRequest } from "@kloster/ai-protocol";
import { ChatView } from "@/app/views/chat-view";
import type {
  DurableAgentRunnerOptions,
  DurableAgentRunnerResult,
} from "@/services/durable-runner";
import type { AppendMessageInput } from "@/services/messages";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";
import type { DurableAgentRun, DurableRunTimeline } from "@/types/durable-agent";
import type { ChatMessageRecord } from "@/types/message";
import type { ChatShell, Project } from "@/types/project";

const mocks = vi.hoisted(() => ({
  runtime: { desktop: true },
  listProjects: vi.fn(),
  listChats: vi.fn(),
  createChat: vi.fn(),
  deleteChat: vi.fn(),
  renameChat: vi.fn(),
  listMessages: vi.fn(),
  appendMessage: vi.fn(),
  deleteMessage: vi.fn(),
  listAiProviders: vi.fn(),
  listProviderModels: vi.fn(),
  startCompletionStream: vi.fn(),
  runDurableProjectAgent: vi.fn(),
  cancelAgentRun: vi.fn(),
  useActiveDurableRun: vi.fn(),
  mergeDurableRunIntoCache: vi.fn(),
  invalidateDurableWorkflow: vi.fn(),
}));

vi.mock("@/services/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/tauri")>();

  return {
    ...actual,
    isDesktopRuntime: () => mocks.runtime.desktop,
  };
});

vi.mock("@/services/projects", () => ({
  listProjects: mocks.listProjects,
  addProject: vi.fn(),
  pickProjectFolder: vi.fn(),
  markProjectOpened: vi.fn(),
  removeProject: vi.fn(),
  renameProject: vi.fn(),
}));

vi.mock("@/services/chats", () => ({
  listChats: mocks.listChats,
  createChat: mocks.createChat,
  deleteChat: mocks.deleteChat,
  renameChat: mocks.renameChat,
}));

vi.mock("@/services/messages", () => ({
  listMessages: mocks.listMessages,
  appendMessage: mocks.appendMessage,
  deleteMessage: mocks.deleteMessage,
}));

vi.mock("@/services/ai", () => ({
  listAiProviders: mocks.listAiProviders,
  listProviderModels: mocks.listProviderModels,
  saveProviderKey: vi.fn(),
  saveProviderBaseUrl: vi.fn(),
  removeProviderCredentials: vi.fn(),
  testProvider: vi.fn(),
  startCompletionStream: mocks.startCompletionStream,
}));

vi.mock("@/services/durable-runner", () => ({
  runDurableProjectAgent: mocks.runDurableProjectAgent,
  resumeDurableProjectAgent: vi.fn(),
}));

vi.mock("@/services/durable-agent", () => ({
  cancelAgentRun: mocks.cancelAgentRun,
}));

vi.mock("@/hooks/use-active-durable-run", () => ({
  useActiveDurableRun: mocks.useActiveDurableRun,
  mergeDurableRunIntoCache: mocks.mergeDurableRunIntoCache,
}));

vi.mock("@/hooks/use-durable-workflow", () => ({
  invalidateDurableWorkflow: mocks.invalidateDurableWorkflow,
}));

vi.mock("@/components/durable/durable-attention-banner", async () => {
  const React = await import("react");

  return {
    DurableAttentionBanner: (props: { projectId: string; chatId: string; onReview: () => void }) =>
      React.createElement(
        "div",
        {
          "data-testid": "durable-attention-banner",
          "data-project-id": props.projectId,
          "data-chat-id": props.chatId,
        },
        React.createElement(
          "button",
          { type: "button", onClick: props.onReview },
          "Review attention",
        ),
      ),
  };
});

const project: Project = {
  id: "project-1",
  name: "Demo",
  rootPath: "D:\\work\\demo",
  createdAt: 1,
  updatedAt: 2,
  lastOpenedAt: 2,
};

const limits = {
  maxSteps: 6,
  maxContextChars: 60_000,
  maxToolCalls: 20,
  toolTimeoutMs: 30_000,
  maxDuplicateToolCalls: 3,
  requirePlan: true,
};

function makeChat(overrides: Partial<ChatShell> = {}): ChatShell {
  return {
    id: "chat-1",
    projectId: project.id,
    title: "Fix login",
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  };
}

function makeDurableRun(overrides: Partial<DurableAgentRun> = {}): DurableAgentRun {
  return {
    id: "durable-run-1",
    chatId: "chat-1",
    projectId: project.id,
    goal: "Fix the login flow",
    mode: "agent",
    workflowKind: "durable",
    status: "executing_model",
    provider: "openai",
    modelId: "model-1",
    modelSettings: null,
    loopLimits: limits,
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
    runVersion: 3,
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
    limits: run.loopLimits,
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

function makeDurableState(overrides: Record<string, unknown> = {}) {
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
    refresh: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function installMessageStore(): ChatMessageRecord[] {
  const stored: ChatMessageRecord[] = [];
  let nextId = 1;

  mocks.listMessages.mockImplementation(async () => [...stored]);
  mocks.appendMessage.mockImplementation(async (input: AppendMessageInput) => {
    const id = nextId;
    nextId += 1;
    const message: ChatMessageRecord = {
      id: `message-${id}`,
      chatId: input.chatId,
      role: input.role,
      content: input.content,
      provider: input.provider ?? null,
      modelId: input.modelId ?? null,
      status: input.status,
      error: input.error ?? null,
      attachments: input.attachments ?? [],
      createdAt: id,
      updatedAt: id,
    };
    stored.push(message);
    return message;
  });

  return stored;
}

function setActiveChatState(chat: ChatShell) {
  useUIStore.getState().setActiveProjectId(project.id);
  useUIStore.getState().setActiveChatId(chat.id);
  useUIStore.getState().setSelectedModel({
    provider: "openai",
    model: "model-1",
    displayName: "Model One",
  });
}

describe("ChatView", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
    mocks.runtime.desktop = true;
    mocks.listProjects.mockReset();
    mocks.listChats.mockReset();
    mocks.createChat.mockReset();
    mocks.deleteChat.mockReset();
    mocks.renameChat.mockReset();
    mocks.listMessages.mockReset();
    mocks.appendMessage.mockReset();
    mocks.deleteMessage.mockReset();
    mocks.listAiProviders.mockReset();
    mocks.listProviderModels.mockReset();
    mocks.startCompletionStream.mockReset();
    mocks.runDurableProjectAgent.mockReset();
    mocks.cancelAgentRun.mockReset();
    mocks.useActiveDurableRun.mockReset();
    mocks.mergeDurableRunIntoCache.mockReset().mockResolvedValue(undefined);
    mocks.invalidateDurableWorkflow.mockReset().mockResolvedValue(undefined);

    mocks.listProjects.mockResolvedValue([project]);
    mocks.listChats.mockResolvedValue([]);
    mocks.listAiProviders.mockResolvedValue([]);
    mocks.listMessages.mockResolvedValue([]);
    mocks.useActiveDurableRun.mockReturnValue(makeDurableState());
  });

  it("creates a chat shell and keeps it selected after the list refreshes", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Fix login" });

    mocks.listChats.mockResolvedValueOnce([]).mockResolvedValue([chat]);
    mocks.createChat.mockResolvedValue(chat);

    renderWithProviders(<ChatView />);

    const newChatButtons = await screen.findAllByRole("button", { name: /New chat/ });
    await user.click(newChatButtons[0]);

    await waitFor(() => {
      expect(mocks.createChat).toHaveBeenCalledWith("project-1");
    });

    expect(await screen.findByRole("button", { name: /^Fix login/ })).toBeInTheDocument();
    expect(await screen.findByText("Send a message to start")).toBeInTheDocument();
    expect(useUIStore.getState().activeChatId).toBe("chat-1");
  });

  it("streams a completion, persists the assistant message, and renders it", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Ask about the project" });
    const captured: { request: StreamRequest | null } = { request: null };
    let emitEvent: ((event: AiEvent) => void) | null = null;

    installMessageStore();
    mocks.listChats.mockResolvedValue([chat]);
    mocks.startCompletionStream.mockImplementation(
      (streamRequest: StreamRequest, onEvent: (event: AiEvent) => void) => {
        captured.request = streamRequest;
        emitEvent = onEvent;

        return {
          requestId: "request-1",
          started: Promise.resolve(),
          cancel: vi.fn().mockResolvedValue(true),
        };
      },
    );

    useUIStore.getState().setActiveProjectId(project.id);
    useUIStore.getState().setActiveChatId(chat.id);
    useUIStore.getState().setComposerMode("ask");
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    renderWithProviders(<ChatView />);

    expect(
      await screen.findByRole("button", { name: /^Ask about the project/ }),
    ).toBeInTheDocument();

    const textarea = await screen.findByLabelText("Describe a task");
    await user.type(textarea, "Explain this");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(mocks.appendMessage).toHaveBeenCalledTimes(1);
      expect(captured.request).not.toBeNull();
    });
    expect(captured.request?.provider).toBe("openai");
    expect(captured.request?.model).toBe("model-1");
    expect(captured.request?.messages[0]).toEqual({ role: "user", content: "Explain this" });
    expect(await screen.findByRole("button", { name: "Stop generation" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel run" })).not.toBeInTheDocument();

    await act(async () => {
      emitEvent?.({ type: "text_delta", text: "Hello" });
      emitEvent?.({ type: "completed", stopReason: "stop" });
    });

    await waitFor(() => {
      expect(mocks.appendMessage).toHaveBeenCalledTimes(2);
    });
    const assistantInput = mocks.appendMessage.mock.calls[1][0] as AppendMessageInput;
    expect(assistantInput.role).toBe("assistant");
    expect(assistantInput.content).toBe("Hello");
    expect(assistantInput.status).toBe("complete");
    expect(await screen.findByText("Hello")).toBeInTheDocument();
    expect(await screen.findByText("Explain this")).toBeInTheDocument();
  });

  it("hydrates durable run activity, recorded plan, progress, and banner on reload", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Audit auth" });
    const run = makeDurableRun({
      status: "executing_model",
      goal: "Audit auth",
      stepsUsed: 2,
      toolCallsUsed: 3,
      runVersion: 4,
    });
    const timeline = makeTimeline(run, {
      planRevisions: [
        { seq: 1, recordedAt: 1, steps: ["Old step"], replaced: false },
        { seq: 2, recordedAt: 2, steps: ["Read auth module", "Report findings"], replaced: true },
      ],
      activity: [
        {
          id: "activity-1",
          kind: "tool",
          title: "read_file",
          detail: "src/auth.ts",
          status: "ok",
          timestamp: Date.UTC(2026, 0, 1, 12, 0, 0),
        },
      ],
      pending: {
        pendingApprovals: 2,
        pendingExecutions: 1,
        unknownCount: 0,
        interrupted: false,
      },
    });

    mocks.listChats.mockResolvedValue([chat]);
    mocks.useActiveDurableRun.mockReturnValue(
      makeDurableState({
        activeRun: run,
        timeline,
        blocking: true,
        pendingApprovals: 2,
        pendingExecutions: 1,
      }),
    );

    setActiveChatState(chat);
    useUIStore.getState().setComposerMode("agent");

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("button", { name: /^Audit auth/ })).toBeInTheDocument();
    expect(mocks.useActiveDurableRun).toHaveBeenCalledWith(chat.id, project.id);

    const region = await screen.findByRole("region", { name: "Agent run activity" });
    expect(within(region).getByText("Audit auth")).toBeInTheDocument();
    expect(within(region).getByText("Status: Executing model")).toBeInTheDocument();
    expect(within(region).getByText("Recorded plan (informational)")).toBeInTheDocument();
    expect(within(region).getByText("Read auth module")).toBeInTheDocument();
    expect(within(region).getByText("Report findings")).toBeInTheDocument();
    expect(within(region).queryByText("Old step")).not.toBeInTheDocument();
    expect(within(region).getByText("2 / 6")).toBeInTheDocument();
    expect(within(region).getByText("3 / 20")).toBeInTheDocument();
    expect(within(region).getByText("60,000 chars")).toBeInTheDocument();
    expect(within(region).getByRole("list", { name: "Run activity" })).toHaveTextContent(
      "read_file",
    );
    expect(within(region).getByText("2 pending approvals awaiting review")).toBeInTheDocument();
    expect(screen.queryByText("Agent activity")).not.toBeInTheDocument();
    expect(screen.getByText("Agent is working; changes require approval...")).toBeInTheDocument();

    const banner = screen.getByTestId("durable-attention-banner");
    expect(banner).toHaveAttribute("data-project-id", project.id);
    expect(banner).toHaveAttribute("data-chat-id", chat.id);
    await user.click(screen.getByRole("button", { name: "Review attention" }));
    expect(useUIStore.getState().rightPanelOpen).toBe(true);
    expect(useUIStore.getState().rightPanelTab).toBe("workflow");

    await user.type(screen.getByLabelText("Describe a task"), "Next task");
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
  });

  it("wires onUpdate and onError, merges the final run, invalidates workflow, and appends the summary", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Explain auth" });
    installMessageStore();
    const createdRun = makeDurableRun({
      status: "created",
      goal: "Explain auth",
      runVersion: 1,
    });
    const completedRun = makeDurableRun({
      status: "completed",
      goal: "Explain auth",
      runVersion: 4,
      summary: "Auth uses tokens.",
      updatedAt: 5,
    });
    const captured: { options: DurableAgentRunnerOptions | null } = { options: null };
    let resolveRun: (value: DurableAgentRunnerResult) => void = () => {};
    const pendingRun = new Promise<DurableAgentRunnerResult>((resolve) => {
      resolveRun = resolve;
    });

    mocks.listChats.mockResolvedValue([chat]);
    mocks.runDurableProjectAgent.mockImplementation((options: DurableAgentRunnerOptions) => {
      captured.options = options;
      return pendingRun;
    });

    setActiveChatState(chat);
    useUIStore.getState().setComposerMode("agent");

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("button", { name: /^Explain auth/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Describe a task"), "Explain auth");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(mocks.runDurableProjectAgent).toHaveBeenCalledTimes(1);
    });
    expect(captured.options).not.toBeNull();
    expect(typeof captured.options?.onUpdate).toBe("function");
    expect(typeof captured.options?.onError).toBe("function");

    await act(async () => {
      await captured.options?.onUpdate?.(createdRun);
    });
    expect(mocks.mergeDurableRunIntoCache).toHaveBeenCalledWith(expect.anything(), createdRun);

    await act(async () => {
      captured.options?.onError?.("Transient provider issue");
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Transient provider issue");

    await act(async () => {
      resolveRun({
        run: completedRun,
        status: "completed",
        summary: "Auth uses tokens.",
        error: null,
      });
    });

    await waitFor(() => {
      expect(mocks.appendMessage).toHaveBeenCalledTimes(2);
    });
    const summaryInput = mocks.appendMessage.mock.calls[1][0] as AppendMessageInput;
    expect(summaryInput.role).toBe("assistant");
    expect(summaryInput.content).toBe("Auth uses tokens.");
    expect(mocks.mergeDurableRunIntoCache).toHaveBeenCalledWith(expect.anything(), completedRun);
    expect(mocks.invalidateDurableWorkflow).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        projectId: project.id,
        chatId: chat.id,
        runId: completedRun.id,
      }),
    );
    expect((await screen.findAllByText("Auth uses tokens.")).length).toBeGreaterThan(0);
  });

  it("shows explicit cancelled feedback and does not append a summary", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Stop work" });
    installMessageStore();
    const cancelledRun = makeDurableRun({
      status: "cancelled",
      goal: "Stop work",
      runVersion: 5,
    });
    mocks.listChats.mockResolvedValue([chat]);
    mocks.runDurableProjectAgent.mockResolvedValue({
      run: cancelledRun,
      status: "cancelled",
      summary: null,
      error: null,
    } satisfies DurableAgentRunnerResult);

    setActiveChatState(chat);

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("button", { name: /^Stop work/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Describe a task"), "Stop work");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(screen.getByText("Run cancelled.")).toBeInTheDocument();
    });
    expect(mocks.appendMessage).toHaveBeenCalledTimes(1);
    expect(mocks.mergeDurableRunIntoCache).toHaveBeenCalledWith(expect.anything(), cancelledRun);
    expect(mocks.invalidateDurableWorkflow).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ chatId: chat.id, runId: cancelledRun.id }),
    );
  });

  it("shows explicit failed feedback", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Fail work" });
    installMessageStore();
    const failedRun = makeDurableRun({
      status: "failed",
      goal: "Fail work",
      error: "Model unavailable",
      errorCode: "provider_request_failed",
    });
    mocks.listChats.mockResolvedValue([chat]);
    mocks.runDurableProjectAgent.mockResolvedValue({
      run: failedRun,
      status: "failed",
      summary: null,
      error: "Model unavailable",
    } satisfies DurableAgentRunnerResult);

    setActiveChatState(chat);

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("button", { name: /^Fail work/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Describe a task"), "Fail work");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Model unavailable");
    expect(mocks.appendMessage).toHaveBeenCalledTimes(1);
  });

  it("opens the workflow panel when a run pauses and keeps the attention banner visible", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Pause work" });
    installMessageStore();
    const pausedRun = makeDurableRun({
      status: "awaiting_approval",
      goal: "Pause work",
      runVersion: 6,
    });
    mocks.listChats.mockResolvedValue([chat]);
    mocks.runDurableProjectAgent.mockResolvedValue({
      run: pausedRun,
      status: "paused",
      summary: null,
      error: null,
    } satisfies DurableAgentRunnerResult);

    setActiveChatState(chat);

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("button", { name: /^Pause work/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Describe a task"), "Pause work");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send message" }));

    expect(
      await screen.findByText("Run paused — review the Agent panel to continue."),
    ).toBeInTheDocument();
    expect(useUIStore.getState().rightPanelOpen).toBe(true);
    expect(useUIStore.getState().rightPanelTab).toBe("workflow");
    expect(screen.getByTestId("durable-attention-banner")).toHaveAttribute("data-chat-id", chat.id);
  });

  it("shows a live active run on reload, disables the composer, and cancels through native state", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Resume work" });
    const run = makeDurableRun({
      status: "executing_model",
      goal: "Resume work",
      runVersion: 7,
    });
    const updated = makeDurableRun({
      status: "cancelled",
      goal: "Resume work",
      runVersion: 8,
      updatedAt: 9,
    });

    mocks.listChats.mockResolvedValue([chat]);
    mocks.useActiveDurableRun.mockReturnValue(
      makeDurableState({
        activeRun: run,
        timeline: makeTimeline(run),
        blocking: true,
      }),
    );
    mocks.cancelAgentRun.mockResolvedValue(updated);

    setActiveChatState(chat);
    useUIStore.getState().setComposerMode("agent");

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("button", { name: /^Resume work/ })).toBeInTheDocument();
    const region = await screen.findByRole("region", { name: "Agent run activity" });
    expect(within(region).getByText("Status: Executing model")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();

    await user.click(within(region).getByRole("button", { name: "Cancel run" }));

    await waitFor(() => {
      expect(mocks.cancelAgentRun).toHaveBeenCalledWith(run.id, 7);
    });
    expect(mocks.mergeDurableRunIntoCache).toHaveBeenCalledWith(expect.anything(), updated);
    expect(mocks.invalidateDurableWorkflow).toHaveBeenCalledWith(expect.anything(), {
      projectId: project.id,
      chatId: chat.id,
      runId: run.id,
    });
    expect(await within(region).findByText("Run cancelled.")).toBeInTheDocument();
    expect(mocks.runDurableProjectAgent).not.toHaveBeenCalled();
  });

  it("shows the resume CTA for an interrupted run without a local promise", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Interrupted work" });
    const run = makeDurableRun({
      status: "interrupted",
      goal: "Interrupted work",
      runVersion: 5,
    });

    mocks.listChats.mockResolvedValue([chat]);
    mocks.useActiveDurableRun.mockReturnValue(
      makeDurableState({
        activeRun: run,
        timeline: makeTimeline(run, {
          pending: {
            pendingApprovals: 0,
            pendingExecutions: 0,
            unknownCount: 0,
            interrupted: true,
          },
        }),
        blocking: true,
        interrupted: true,
      }),
    );

    setActiveChatState(chat);

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("button", { name: /^Interrupted work/ })).toBeInTheDocument();
    const region = await screen.findByRole("region", { name: "Agent run activity" });
    expect(within(region).getByText("Status: Interrupted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();

    await user.click(within(region).getByRole("button", { name: "Resume in Agent panel" }));
    expect(useUIStore.getState().rightPanelOpen).toBe(true);
    expect(useUIStore.getState().rightPanelTab).toBe("workflow");
    expect(mocks.runDurableProjectAgent).not.toHaveBeenCalled();
  });

  it("preserves the persisted composer mode on mount and routes edit mode to the durable runner", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Edit work" });
    installMessageStore();
    const run = makeDurableRun({ status: "completed", goal: "Edit work", runVersion: 2 });
    mocks.listChats.mockResolvedValue([chat]);
    mocks.runDurableProjectAgent.mockResolvedValue({
      run,
      status: "completed",
      summary: null,
      error: null,
    } satisfies DurableAgentRunnerResult);

    setActiveChatState(chat);
    useUIStore.getState().setComposerMode("edit");

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("button", { name: /^Edit work/ })).toBeInTheDocument();
    expect(useUIStore.getState().composerMode).toBe("edit");
    expect(screen.getByRole("button", { name: "Edit" })).toHaveAttribute("aria-pressed", "true");

    await user.type(screen.getByLabelText("Describe a task"), "Edit work");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(mocks.runDurableProjectAgent).toHaveBeenCalledTimes(1);
    });
    const options = mocks.runDurableProjectAgent.mock.calls[0][0] as DurableAgentRunnerOptions;
    expect(options.mode).toBe("edit");
  });

  it("treats a null active chat as a fresh task draft and creates a chat on submit", async () => {
    const user = userEvent.setup();
    const previousChat = makeChat({ id: "chat-old", title: "Previous chat" });
    const newChat = makeChat({ id: "chat-new", title: "Fresh task" });
    installMessageStore();
    const run = makeDurableRun({
      id: "run-new",
      chatId: newChat.id,
      goal: "Fix login",
      status: "completed",
    });

    mocks.listChats.mockResolvedValue([previousChat]);
    mocks.createChat.mockResolvedValue(newChat);
    mocks.runDurableProjectAgent.mockResolvedValue({
      run,
      status: "completed",
      summary: null,
      error: null,
    } satisfies DurableAgentRunnerResult);

    useUIStore.getState().setActiveProjectId(project.id);
    useUIStore.getState().setActiveChatId(null);
    useUIStore.getState().setComposerMode("agent");
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    renderWithProviders(<ChatView />);

    expect(await screen.findByText("New task")).toBeInTheDocument();
    expect(screen.queryByTestId("durable-attention-banner")).not.toBeInTheDocument();
    expect(useUIStore.getState().activeChatId).toBeNull();

    await user.type(screen.getByLabelText("Describe a task"), "Fix login");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(mocks.createChat).toHaveBeenCalledWith(project.id);
    });
    await waitFor(() => {
      expect(mocks.runDurableProjectAgent).toHaveBeenCalledTimes(1);
    });
    expect(mocks.appendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ chatId: newChat.id, role: "user", content: "Fix login" }),
    );
    const options = mocks.runDurableProjectAgent.mock.calls[0][0] as DurableAgentRunnerOptions;
    expect(options.chatId).toBe(newChat.id);
    expect(options.mode).toBe("agent");
    expect(useUIStore.getState().activeChatId).toBe(newChat.id);
  });

  it("labels the composer stop control as Cancel run during a durable agent run", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Fix the bug" });
    const run = makeDurableRun({ status: "executing_model", goal: "Fix the bug", runVersion: 3 });
    const captured: { signal: AbortSignal | undefined } = { signal: undefined };
    let resolveRun: (value: DurableAgentRunnerResult) => void = () => {};
    const pendingRun = new Promise<DurableAgentRunnerResult>((resolve) => {
      resolveRun = resolve;
    });

    installMessageStore();
    mocks.listChats.mockResolvedValue([chat]);
    mocks.runDurableProjectAgent.mockImplementation((options: DurableAgentRunnerOptions) => {
      captured.signal = options.signal;
      return pendingRun;
    });

    setActiveChatState(chat);
    useUIStore.getState().setComposerMode("agent");

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("button", { name: /^Fix the bug/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Describe a task"), "Fix the bug");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(mocks.runDurableProjectAgent).toHaveBeenCalledTimes(1);
    });
    const composer = screen.getByRole("form", { name: "Task composer" });
    const cancelButton = within(composer).getByRole("button", { name: "Cancel run" });
    expect(
      within(composer).queryByRole("button", { name: "Stop generation" }),
    ).not.toBeInTheDocument();

    await user.click(cancelButton);
    expect(captured.signal?.aborted).toBe(true);

    await act(async () => {
      resolveRun({
        run,
        status: "completed",
        summary: null,
        error: null,
      });
    });

    await waitFor(() => {
      expect(
        within(composer).queryByRole("button", { name: "Cancel run" }),
      ).not.toBeInTheDocument();
    });
  });

  it("asks for a project before creating chat state", async () => {
    mocks.listProjects.mockResolvedValue([]);

    renderWithProviders(<ChatView />);

    expect(await screen.findByText("Open a project first")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open a project" })).toBeInTheDocument();
  });

  it("renders a retry-free error when the chat list cannot load", async () => {
    mocks.listChats.mockRejectedValue(new Error("Chat store unavailable"));

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Chat store unavailable");
  });

  it("renders a retryable message-history error", async () => {
    const chat = makeChat({ id: "chat-error", title: "History unavailable" });

    mocks.listChats.mockResolvedValue([chat]);
    mocks.listMessages.mockRejectedValue(new Error("Message store unavailable"));
    useUIStore.getState().setActiveProjectId(project.id);
    useUIStore.getState().setActiveChatId(chat.id);

    renderWithProviders(<ChatView />);

    expect(await screen.findByText("Message store unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry loading messages" })).toBeInTheDocument();
  });
});
