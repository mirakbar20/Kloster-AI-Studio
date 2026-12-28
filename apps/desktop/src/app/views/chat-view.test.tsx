import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AiEvent, StreamRequest } from "@kloster/ai-protocol";
import { ChatView } from "@/app/views/chat-view";
import type {
  DurableAgentRunnerOptions,
  DurableAgentRunnerResult,
} from "@/services/durable-runner";
import { messagesIn } from "@/i18n";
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
  exportChat: vi.fn(),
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
  resumeDurableProjectAgent: vi.fn(),
  useDurableRunWorkflow: vi.fn(),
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
  markProjectOpened: vi.fn(),
  removeProject: vi.fn(),
  renameProject: vi.fn(),
}));

vi.mock("@/services/chats", () => ({
  listChats: mocks.listChats,
  createChat: mocks.createChat,
  deleteChat: mocks.deleteChat,
  exportChat: mocks.exportChat,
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
  resumeDurableProjectAgent: mocks.resumeDurableProjectAgent,
}));

vi.mock("@/services/durable-agent", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/durable-agent")>()),
  cancelAgentRun: mocks.cancelAgentRun,
}));

vi.mock("@/hooks/use-active-durable-run", () => ({
  useActiveDurableRun: mocks.useActiveDurableRun,
  mergeDurableRunIntoCache: mocks.mergeDurableRunIntoCache,
}));

vi.mock("@/hooks/use-durable-workflow", () => ({
  invalidateDurableWorkflow: mocks.invalidateDurableWorkflow,
  useDurableRunWorkflow: mocks.useDurableRunWorkflow,
  useDurableOperationDetail: () => ({ data: undefined, isPending: true, isError: false }),
}));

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
      errorCode: input.errorCode ?? null,
      attachments: input.attachments ?? [],
      createdAt: id,
      updatedAt: id,
    };
    stored.push(message);
    return message;
  });

  return stored;
}

/** The merged run is what the real hook would read back from the query cache. */
function showMergedRun() {
  let merged: DurableAgentRun | null = null;

  mocks.mergeDurableRunIntoCache.mockImplementation(async (_client: unknown, run) => {
    merged = run as DurableAgentRun;
  });
  mocks.useActiveDurableRun.mockImplementation(() =>
    makeDurableState(merged ? { latestRun: merged, timeline: makeTimeline(merged) } : {}),
  );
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
    mocks.resumeDurableProjectAgent.mockReset();
    mocks.useDurableRunWorkflow.mockReset().mockReturnValue({
      operations: { data: [], isPending: false, error: null },
      commands: { data: [], isPending: false, error: null },
    });

    mocks.listProjects.mockResolvedValue([project]);
    mocks.listChats.mockResolvedValue([]);
    mocks.listAiProviders.mockResolvedValue([]);
    mocks.listProviderModels.mockResolvedValue({ models: [] });
    mocks.listMessages.mockResolvedValue([]);
    mocks.useActiveDurableRun.mockReturnValue(makeDurableState());
  });

  it("renames the chat from its header and keeps the form open when saving fails", async () => {
    const user = userEvent.setup();
    const chat = makeChat();
    mocks.listChats.mockResolvedValue([chat]);
    mocks.renameChat.mockRejectedValueOnce(new Error("Title could not be saved"));
    mocks.renameChat.mockResolvedValue({ ...chat, title: "Fix sign-in" });
    setActiveChatState(chat);

    renderWithProviders(<ChatView />);

    await user.click(await screen.findByRole("button", { name: "Rename task" }));
    const title = screen.getByRole("textbox", { name: "Task name" });
    await user.clear(title);
    await user.type(title, "Fix sign-in");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Title could not be saved");
    expect(title).toHaveValue("Fix sign-in");

    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.queryByRole("textbox", { name: "Task name" })).not.toBeInTheDocument();
    });
    expect(mocks.renameChat).toHaveBeenLastCalledWith("chat-1", "Fix sign-in");
  });

  it("saves the conversation to a file and says when that failed", async () => {
    const user = userEvent.setup();
    const chat = makeChat();
    mocks.listChats.mockResolvedValue([chat]);
    mocks.exportChat.mockReset().mockResolvedValueOnce(true);
    setActiveChatState(chat);
    renderWithProviders(<ChatView />);

    const save = await screen.findByRole("button", { name: "Save the conversation to a file" });
    await user.click(save);
    expect(mocks.exportChat).toHaveBeenCalledExactlyOnceWith("chat-1");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    mocks.exportChat.mockRejectedValueOnce({ code: "chat_not_saved", message: "denied" });
    await user.click(save);
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose another folder");
  });

  it("deletes a chat only after the confirmation and never while its run is open", async () => {
    const user = userEvent.setup();
    const chat = makeChat();
    const run = makeDurableRun({ status: "awaiting_approval" });
    mocks.listChats.mockResolvedValue([chat]);
    mocks.deleteChat.mockResolvedValue(undefined);
    mocks.useActiveDurableRun.mockReturnValue(
      makeDurableState({ activeRun: run, timeline: makeTimeline(run), blocking: true }),
    );
    setActiveChatState(chat);

    renderWithProviders(<ChatView />);

    const toggle = await screen.findByRole("button", { name: "Delete task" });
    await user.click(toggle);
    const confirmation = screen.getByRole("group", { name: "Delete this task?" });
    expect(mocks.deleteChat).not.toHaveBeenCalled();
    await user.click(within(confirmation).getByRole("button", { name: "Delete task" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Stop the task before you delete it.",
    );
    expect(mocks.deleteChat).not.toHaveBeenCalled();

    mocks.useActiveDurableRun.mockReturnValue(makeDurableState());
    await user.click(screen.getByRole("button", { name: "Hide this error" }));
    await user.click(screen.getByRole("button", { name: "Delete task" }));
    await user.click(
      within(screen.getByRole("group", { name: "Delete this task?" })).getByRole("button", {
        name: "Delete task",
      }),
    );

    await waitFor(() => {
      expect(mocks.deleteChat).toHaveBeenCalledWith("chat-1");
    });
    expect(useUIStore.getState().activeChatId).toBeNull();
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
      await screen.findByRole("heading", { level: 1, name: "Ask about the project" }),
    ).toBeInTheDocument();

    const textarea = await screen.findByLabelText("Task text");
    await user.type(textarea, "Explain this");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(mocks.appendMessage).toHaveBeenCalledTimes(1);
      expect(captured.request).not.toBeNull();
    });
    expect(captured.request?.provider).toBe("openai");
    expect(captured.request?.model).toBe("model-1");
    expect(captured.request?.messages[0]).toEqual({ role: "user", content: "Explain this" });
    expect(await screen.findByRole("button", { name: "Stop the answer" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stop the task" })).not.toBeInTheDocument();

    await act(async () => {
      emitEvent?.({ type: "text_delta", text: "Hello" });
      emitEvent?.({ type: "completed", stopReason: "stop", end: "complete" });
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

  it("keeps an answer that hit its length limit and continues it on request", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Long answer" });
    const requests: StreamRequest[] = [];
    const emitters: Array<(event: AiEvent) => void> = [];

    installMessageStore();
    mocks.listChats.mockResolvedValue([chat]);
    mocks.startCompletionStream.mockImplementation(
      (streamRequest: StreamRequest, onEvent: (event: AiEvent) => void) => {
        requests.push(streamRequest);
        emitters.push(onEvent);
        return {
          requestId: `request-${requests.length}`,
          started: Promise.resolve(),
          cancel: vi.fn().mockResolvedValue(true),
        };
      },
    );
    setActiveChatState(chat);
    useUIStore.getState().setComposerMode("ask");

    renderWithProviders(<ChatView />);
    await user.type(await screen.findByLabelText("Task text"), "Explain this");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(emitters).toHaveLength(1));

    await act(async () => {
      emitters[0]({ type: "text_delta", text: "The first half" });
      emitters[0]({ type: "completed", stopReason: "max_tokens", end: "cut_off" });
    });

    expect(await screen.findByText("The first half")).toBeInTheDocument();
    expect(mocks.appendMessage.mock.calls[1][0]).toMatchObject({
      role: "assistant",
      status: "truncated",
      error: null,
    });
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Continue the answer" }));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].messages).toEqual([
      { role: "user", content: "Explain this" },
      { role: "assistant", content: "The first half" },
      { role: "user", content: "Continue from where you stopped." },
    ]);
  });

  it("names a failed answer once, in the chosen language, and saves its code", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Wrong key" });
    let emitEvent: ((event: AiEvent) => void) | null = null;

    installMessageStore();
    mocks.listChats.mockResolvedValue([chat]);
    mocks.startCompletionStream.mockImplementation(
      (_request: StreamRequest, onEvent: (event: AiEvent) => void) => {
        emitEvent = onEvent;
        return {
          requestId: "request-1",
          started: Promise.resolve(),
          cancel: vi.fn().mockResolvedValue(true),
        };
      },
    );
    setActiveChatState(chat);
    useUIStore.getState().setComposerMode("ask");
    useUIStore.getState().setLanguage("uz");
    const { composer, errors } = messagesIn("uz");

    renderWithProviders(<ChatView />);
    await user.type(await screen.findByLabelText(composer.taskText), "Tushuntir");
    await waitFor(() => expect(screen.getByRole("button", { name: composer.send })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: composer.send }));
    await waitFor(() => expect(emitEvent).not.toBeNull());
    await act(async () => {
      emitEvent?.({
        type: "error",
        code: "provider_auth_failed",
        message: "The provider rejected the API key.",
      });
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(errors.known.provider_auth_failed);
    expect(screen.queryByText(/rejected the API key/)).not.toBeInTheDocument();
    expect(mocks.appendMessage.mock.calls[1][0]).toMatchObject({
      status: "error",
      error: "The provider rejected the API key.",
      errorCode: "provider_auth_failed",
    });
  });

  it("explains why an answer the model declined cannot be used", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Declined" });
    let emitEvent: ((event: AiEvent) => void) | null = null;

    installMessageStore();
    mocks.listChats.mockResolvedValue([chat]);
    mocks.startCompletionStream.mockImplementation(
      (_request: StreamRequest, onEvent: (event: AiEvent) => void) => {
        emitEvent = onEvent;
        return {
          requestId: "request-1",
          started: Promise.resolve(),
          cancel: vi.fn().mockResolvedValue(true),
        };
      },
    );
    setActiveChatState(chat);
    useUIStore.getState().setComposerMode("ask");

    renderWithProviders(<ChatView />);
    await user.type(await screen.findByLabelText("Task text"), "Explain this");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(emitEvent).not.toBeNull());
    await act(async () => {
      emitEvent?.({ type: "completed", stopReason: "refusal", end: "refused" });
    });

    await waitFor(() => expect(mocks.appendMessage).toHaveBeenCalledTimes(2));
    expect(mocks.appendMessage.mock.calls[1][0]).toMatchObject({
      status: "error",
      error: expect.stringContaining("declined to answer"),
    });
    expect(
      await screen.findByText(
        "The model declined to answer this. Change the request or choose another model.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the active run inside the conversation on reload and keeps sending off", async () => {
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
          title: "read_file src/auth.ts (start 1, count 200)",
          detail: null,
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

    expect(
      await screen.findByRole("heading", { level: 1, name: "Audit auth" }),
    ).toBeInTheDocument();
    expect(mocks.useActiveDurableRun).toHaveBeenCalledWith(chat.id, project.id);

    const region = await screen.findByRole("region", { name: "Task progress" });
    expect(screen.getByRole("region", { name: "Conversation" })).toContainElement(region);
    expect(within(region).getByRole("status")).toHaveTextContent("Waiting for the model");
    expect(within(region).getByText(/^2 steps done/)).toBeInTheDocument();
    expect(within(region).getByText("Read 1 file")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Conversations" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Project chats" })).not.toBeInTheDocument();
    expect(
      screen.getByText(/Finish or stop the task above before you send another message/),
    ).toBeInTheDocument();

    await user.click(within(region).getByRole("button", { name: "Details" }));
    expect(within(region).getByText("Read auth module")).toBeInTheDocument();
    expect(within(region).queryByText("Old step")).not.toBeInTheDocument();
    await user.click(within(region).getByRole("button", { name: "Open the task panel" }));
    expect(useUIStore.getState().rightPanelOpen).toBe(true);
    expect(useUIStore.getState().rightPanelTab).toBe("workflow");

    await user.type(screen.getByLabelText("Task text"), "Next task");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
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

    expect(
      await screen.findByRole("heading", { level: 1, name: "Explain auth" }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Task text"), "Explain auth");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));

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
    showMergedRun();
    mocks.runDurableProjectAgent.mockResolvedValue({
      run: cancelledRun,
      status: "cancelled",
      summary: null,
      error: null,
    } satisfies DurableAgentRunnerResult);

    setActiveChatState(chat);

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("heading", { level: 1, name: "Stop work" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Task text"), "Stop work");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(screen.getByText("Task stopped")).toBeInTheDocument();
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
    showMergedRun();
    mocks.runDurableProjectAgent.mockResolvedValue({
      run: failedRun,
      status: "failed",
      summary: null,
      error: "Model unavailable",
    } satisfies DurableAgentRunnerResult);

    setActiveChatState(chat);

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("heading", { level: 1, name: "Fail work" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Task text"), "Fail work");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Model unavailable");
    expect(mocks.appendMessage).toHaveBeenCalledTimes(1);
  });

  it("shows a paused run in place without opening the side panel", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Pause work" });
    installMessageStore();
    const pausedRun = makeDurableRun({
      status: "awaiting_approval",
      goal: "Pause work",
      runVersion: 6,
    });
    mocks.listChats.mockResolvedValue([chat]);
    showMergedRun();
    mocks.runDurableProjectAgent.mockResolvedValue({
      run: pausedRun,
      status: "paused",
      summary: null,
      error: null,
    } satisfies DurableAgentRunnerResult);

    setActiveChatState(chat);

    renderWithProviders(<ChatView />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Pause work" }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Task text"), "Pause work");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Waiting for your decision")).toBeInTheDocument();
    expect(useUIStore.getState().rightPanelOpen).toBe(false);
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

    expect(
      await screen.findByRole("heading", { level: 1, name: "Resume work" }),
    ).toBeInTheDocument();
    const region = await screen.findByRole("region", { name: "Task progress" });
    expect(within(region).getByText("Waiting for the model")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    await user.click(within(region).getByRole("button", { name: "Stop the task" }));

    await waitFor(() => {
      expect(mocks.cancelAgentRun).toHaveBeenCalledWith(run.id, 7);
    });
    expect(mocks.mergeDurableRunIntoCache).toHaveBeenCalledWith(expect.anything(), updated);
    expect(mocks.invalidateDurableWorkflow).toHaveBeenCalledWith(expect.anything(), {
      projectId: project.id,
      chatId: chat.id,
      runId: run.id,
    });
    expect(await within(region).findByText("Task stopped")).toBeInTheDocument();
    expect(mocks.runDurableProjectAgent).not.toHaveBeenCalled();
  });

  it("continues an interrupted run from the conversation and saves its answer", async () => {
    const user = userEvent.setup();
    const chat = makeChat({ title: "Interrupted work" });
    installMessageStore();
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

    expect(
      await screen.findByRole("heading", { level: 1, name: "Interrupted work" }),
    ).toBeInTheDocument();
    const region = await screen.findByRole("region", { name: "Task progress" });
    expect(within(region).getByText("Stopped before it finished")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    mocks.resumeDurableProjectAgent.mockResolvedValue({
      run: makeDurableRun({ status: "completed", runVersion: 9, modelId: "model-2" }),
      status: "completed",
      summary: "Finished the interrupted work.",
      error: null,
    } satisfies DurableAgentRunnerResult);
    await user.click(within(region).getByRole("button", { name: "Continue" }));

    expect(mocks.resumeDurableProjectAgent).toHaveBeenCalledWith(
      run,
      expect.any(AbortSignal),
      expect.any(Function),
      expect.any(Function),
    );
    await waitFor(() => {
      expect(mocks.appendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: "Finished the interrupted work.",
          modelId: "model-2",
        }),
      );
    });
    expect(useUIStore.getState().rightPanelOpen).toBe(false);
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

    expect(await screen.findByRole("heading", { level: 1, name: "Edit work" })).toBeInTheDocument();
    expect(useUIStore.getState().composerMode).toBe("edit");
    expect(screen.getByRole("button", { name: "How to work: Edit" })).toBeInTheDocument();

    await user.type(screen.getByLabelText("Task text"), "Edit work");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));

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

    expect(await screen.findByRole("heading", { name: "New task in Demo" })).toBeInTheDocument();
    expect(useUIStore.getState().activeChatId).toBeNull();

    await user.type(screen.getByLabelText("Task text"), "Fix login");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));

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

  it("sends a task handed over from Home once and keeps the text when it cannot start", async () => {
    const newChat = makeChat({ id: "chat-new", title: "Fix login" });
    installMessageStore();
    mocks.createChat.mockRejectedValueOnce(new Error("Chat store is locked"));
    mocks.createChat.mockResolvedValue(newChat);
    mocks.runDurableProjectAgent.mockResolvedValue({
      run: makeDurableRun({ chatId: newChat.id, status: "completed" }),
      status: "completed",
      summary: null,
      error: null,
    } satisfies DurableAgentRunnerResult);
    setActiveChatState(newChat);
    useUIStore.getState().sendTaskToChat({ content: "Fix login", attachments: [] });

    const user = userEvent.setup();
    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Chat store is locked");
    expect(screen.getByLabelText("Task text")).toHaveValue("Fix login");
    expect(mocks.createChat).toHaveBeenCalledTimes(1);
    expect(useUIStore.getState().taskDraft).toBeNull();

    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(mocks.runDurableProjectAgent).toHaveBeenCalledTimes(1);
    });
    expect(mocks.appendMessage).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Task text")).toHaveValue("");
  });

  it("takes the message back when the chat already has a run", async () => {
    const user = userEvent.setup();
    const chat = makeChat();
    const stored = installMessageStore();
    mocks.listChats.mockResolvedValue([chat]);
    mocks.deleteMessage.mockImplementation(async (id: string) => {
      stored.splice(
        stored.findIndex((message) => message.id === id),
        1,
      );
    });
    mocks.runDurableProjectAgent.mockRejectedValue({
      code: "chat_run_active",
      message: "A run is active.",
      runId: "run-9",
    });
    setActiveChatState(chat);

    renderWithProviders(<ChatView />);

    await user.type(await screen.findByLabelText("Task text"), "Second task");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText(/already being worked on/)).toBeInTheDocument();
    expect(mocks.deleteMessage).toHaveBeenCalledWith("message-1");
    expect(screen.queryByText("Second task")).not.toBeInTheDocument();
  });

  it("offers to stop the task, not an answer, while a task runs", async () => {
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

    expect(
      await screen.findByRole("heading", { level: 1, name: "Fix the bug" }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Task text"), "Fix the bug");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(mocks.runDurableProjectAgent).toHaveBeenCalledTimes(1);
    });
    const composer = screen.getByRole("form", { name: "New task" });
    const cancelButton = within(composer).getByRole("button", { name: "Stop the task" });
    expect(
      within(composer).queryByRole("button", { name: "Stop the answer" }),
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
        within(composer).queryByRole("button", { name: "Stop the task" }),
      ).not.toBeInTheDocument();
    });
  });

  it("asks for a project before creating chat state", async () => {
    mocks.listProjects.mockResolvedValue([]);

    renderWithProviders(<ChatView />);

    expect(await screen.findByText("Open a project first")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open a project" })).toBeInTheDocument();
  });

  it("renders a retryable error when the chat list cannot load", async () => {
    mocks.listChats.mockRejectedValue(new Error("Chat store unavailable"));

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Chat store unavailable");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("renders a retryable message-history error", async () => {
    const chat = makeChat({ id: "chat-error", title: "History unavailable" });

    mocks.listChats.mockResolvedValue([chat]);
    mocks.listMessages.mockRejectedValue(new Error("Message store unavailable"));
    useUIStore.getState().setActiveProjectId(project.id);
    useUIStore.getState().setActiveChatId(chat.id);

    renderWithProviders(<ChatView />);

    expect(await screen.findByText("Message store unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  describe("while the person looks at something else", () => {
    function Workspace() {
      return useUIStore((state) => state.view) === "chat" ? <ChatView /> : <p>Settings page</p>;
    }

    const first = makeChat({ id: "chat-a", title: "First task" });
    const second = makeChat({ id: "chat-b", title: "Second task" });

    async function send(text: string) {
      const user = userEvent.setup();
      await user.type(await screen.findByLabelText("Task text"), text);
      await waitFor(() => expect(screen.getByRole("button", { name: "Send" })).toBeEnabled());
      await user.click(screen.getByRole("button", { name: "Send" }));
    }

    beforeEach(() => {
      installMessageStore();
      mocks.listChats.mockResolvedValue([first, second]);
      setActiveChatState(first);
      useUIStore.setState({ view: "chat" });
    });

    it("goes on with a task while a second one starts in another chat", async () => {
      const signals = new Map<string, AbortSignal | undefined>();
      let finish: (value: DurableAgentRunnerResult) => void = () => {};
      mocks.runDurableProjectAgent.mockImplementation((options: DurableAgentRunnerOptions) => {
        signals.set(options.chatId, options.signal);
        return new Promise((resolve) => {
          if (options.chatId === first.id) {
            finish = resolve;
          }
        });
      });
      useUIStore.getState().setComposerMode("agent");
      renderWithProviders(<Workspace />);
      await send("Fix it");
      await waitFor(() => expect(signals.get(first.id)).toBeDefined());

      act(() => useUIStore.getState().setView("settings"));
      expect(screen.getByText("Settings page")).toBeInTheDocument();
      act(() => {
        useUIStore.getState().setActiveChatId(second.id);
        useUIStore.getState().setView("chat");
      });

      expect(screen.queryByRole("button", { name: "Stop the task" })).not.toBeInTheDocument();
      await send("Next");
      await waitFor(() => expect(signals.get(second.id)).toBeDefined());
      await userEvent.click(await screen.findByRole("button", { name: "Stop the task" }));
      expect(signals.get(second.id)?.aborted).toBe(true);

      act(() => useUIStore.getState().setActiveChatId(first.id));
      expect(await screen.findByRole("button", { name: "Stop the task" })).toBeEnabled();
      act(() => useUIStore.getState().setView("settings"));
      expect(signals.get(first.id)?.aborted).toBe(false);

      await act(async () =>
        finish({
          run: makeDurableRun({ chatId: first.id, status: "completed" }),
          status: "completed",
          summary: "Fixed.",
          error: null,
        }),
      );
      expect(mocks.appendMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({ chatId: first.id, role: "assistant", content: "Fixed." }),
      );
    });

    it("goes on with an answer and saves all of it", async () => {
      let emit: (event: AiEvent) => void = () => {};
      const cancel = vi.fn().mockResolvedValue(true);
      mocks.startCompletionStream.mockImplementation(
        (_request: StreamRequest, onEvent: (event: AiEvent) => void) => {
          emit = onEvent;
          return { requestId: "request-1", started: Promise.resolve(), cancel };
        },
      );
      useUIStore.getState().setComposerMode("ask");
      renderWithProviders(<Workspace />);
      await send("Why?");
      await waitFor(() => expect(mocks.startCompletionStream).toHaveBeenCalled());

      act(() => emit({ type: "text_delta", text: "Because " }));
      act(() => useUIStore.getState().setView("settings"));
      act(() => emit({ type: "text_delta", text: "of the cache." }));
      act(() => useUIStore.getState().setView("chat"));
      expect(await screen.findByText("Because of the cache.")).toBeInTheDocument();
      expect(cancel).not.toHaveBeenCalled();

      act(() => useUIStore.getState().setActiveChatId(second.id));
      await act(async () => emit({ type: "completed", stopReason: "stop", end: "complete" }));
      expect(mocks.appendMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({ chatId: first.id, content: "Because of the cache." }),
      );
    });

    it("keeps unsent text, each in its own task", async () => {
      renderWithProviders(<Workspace />);
      await userEvent.type(await screen.findByLabelText("Task text"), "Half a thought");

      act(() => useUIStore.getState().setActiveChatId(second.id));
      expect(screen.getByLabelText("Task text")).toHaveValue("");
      act(() => useUIStore.getState().setView("settings"));
      act(() => {
        useUIStore.getState().setActiveChatId(first.id);
        useUIStore.getState().setView("chat");
      });
      expect(await screen.findByLabelText("Task text")).toHaveValue("Half a thought");
      expect(localStorage.getItem("kloster.ui.v1")).not.toContain("Half a thought");
    });
  });
});
