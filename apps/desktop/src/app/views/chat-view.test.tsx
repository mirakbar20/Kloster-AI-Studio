import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AiEvent, StreamRequest } from "@kloster/ai-protocol";
import { ChatView } from "@/app/views/chat-view";
import type { ProjectAgentOptions } from "@/services/agent-run";
import type { AppendMessageInput } from "@/services/messages";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";
import type { AgentRun, AgentStep } from "@/types/agent";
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
  runProjectAgent: vi.fn(),
  listAgentRuns: vi.fn(),
  listAgentSteps: vi.fn(),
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

vi.mock("@/services/agent", () => ({
  createAgentRun: vi.fn(),
  updateAgentRun: vi.fn(),
  appendAgentStep: vi.fn(),
  listAgentRuns: mocks.listAgentRuns,
  listAgentSteps: mocks.listAgentSteps,
  searchProjectFiles: vi.fn(),
  getProjectInfo: vi.fn(),
}));

vi.mock("@/services/agent-run", () => ({
  runProjectAgent: mocks.runProjectAgent,
}));

const project: Project = {
  id: "project-1",
  name: "Demo",
  rootPath: "D:\\work\\demo",
  createdAt: 1,
  updatedAt: 2,
  lastOpenedAt: 2,
};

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
    mocks.runProjectAgent.mockReset();
    mocks.listAgentRuns.mockReset();
    mocks.listAgentSteps.mockReset();

    mocks.listProjects.mockResolvedValue([project]);
    mocks.listAiProviders.mockResolvedValue([]);
    mocks.listMessages.mockResolvedValue([]);
    mocks.listAgentRuns.mockResolvedValue([]);
    mocks.listAgentSteps.mockResolvedValue([]);
  });

  it("creates a chat shell and keeps it selected after the list refreshes", async () => {
    const user = userEvent.setup();
    const chat: ChatShell = {
      id: "chat-1",
      projectId: project.id,
      title: "Fix login",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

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
    const chat: ChatShell = {
      id: "chat-1",
      projectId: project.id,
      title: "Ask about the project",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const stored: ChatMessageRecord[] = [];
    let nextId = 1;
    const captured: { request: StreamRequest | null } = { request: null };
    let emitEvent: ((event: AiEvent) => void) | null = null;

    mocks.listChats.mockResolvedValue([chat]);
    mocks.createChat.mockResolvedValue(chat);
    mocks.listMessages.mockImplementation(async () => [...stored]);
    mocks.appendMessage.mockImplementation(async (input: AppendMessageInput) => {
      const message: ChatMessageRecord = {
        id: `message-${nextId}`,
        chatId: input.chatId,
        role: input.role,
        content: input.content,
        provider: input.provider ?? null,
        modelId: input.modelId ?? null,
        status: input.status,
        error: input.error ?? null,
        attachments: input.attachments ?? [],
        createdAt: nextId,
        updatedAt: nextId,
      };
      nextId += 1;
      stored.push(message);
      return message;
    });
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

  it("runs the read-only agent, surfaces steps, and appends its summary", async () => {
    const user = userEvent.setup();
    const chat: ChatShell = {
      id: "chat-1",
      projectId: project.id,
      title: "Explain auth",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const run: AgentRun = {
      id: "run-1",
      chatId: chat.id,
      goal: "Explain auth",
      mode: "agent",
      provider: "openai",
      modelId: "model-1",
      status: "completed",
      summary: "Auth uses tokens.",
      error: null,
      stepCount: 1,
      createdAt: 1,
      updatedAt: 2,
    };
    const step: AgentStep = {
      id: "step-1",
      runId: run.id,
      stepIndex: 1,
      kind: "plan",
      title: "Plan",
      detail: "Inspect src/auth.ts",
      status: "info",
      createdAt: 1,
    };
    const stored: ChatMessageRecord[] = [];
    let nextId = 1;

    mocks.listChats.mockResolvedValue([chat]);
    mocks.createChat.mockResolvedValue(chat);
    mocks.listMessages.mockImplementation(async () => [...stored]);
    mocks.appendMessage.mockImplementation(async (input: AppendMessageInput) => {
      const message: ChatMessageRecord = {
        id: `message-${nextId}`,
        chatId: input.chatId,
        role: input.role,
        content: input.content,
        provider: input.provider ?? null,
        modelId: input.modelId ?? null,
        status: input.status,
        error: input.error ?? null,
        attachments: input.attachments ?? [],
        createdAt: nextId,
        updatedAt: nextId,
      };
      nextId += 1;
      stored.push(message);
      return message;
    });
    mocks.listAgentRuns.mockResolvedValue([run]);
    mocks.listAgentSteps.mockResolvedValue([step]);
    mocks.runProjectAgent.mockImplementation(async (options: ProjectAgentOptions) => {
      options.onStep?.(step);
      return {
        run,
        result: {
          status: "completed",
          summary: "Auth uses tokens.",
          steps: [],
        },
      };
    });

    useUIStore.getState().setActiveProjectId(project.id);
    useUIStore.getState().setActiveChatId(chat.id);
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    renderWithProviders(<ChatView />);

    expect(await screen.findByRole("button", { name: /^Explain auth/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Agent" }));
    await user.type(screen.getByLabelText("Describe a task"), "Explain auth");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(mocks.runProjectAgent).toHaveBeenCalledTimes(1);
    });
    const options = mocks.runProjectAgent.mock.calls[0][0] as ProjectAgentOptions;
    expect(options.goal).toContain("Explain auth");

    await waitFor(() => {
      expect(mocks.appendMessage).toHaveBeenCalledTimes(2);
    });
    const summaryInput = mocks.appendMessage.mock.calls[1][0] as AppendMessageInput;
    expect(summaryInput.role).toBe("assistant");
    expect(summaryInput.content).toBe("Auth uses tokens.");
    expect((await screen.findAllByText("Auth uses tokens.")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("Plan")).length).toBeGreaterThan(0);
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
    const chat: ChatShell = {
      id: "chat-error",
      projectId: project.id,
      title: "History unavailable",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    mocks.listChats.mockResolvedValue([chat]);
    mocks.listMessages.mockRejectedValue(new Error("Message store unavailable"));
    useUIStore.getState().setActiveProjectId(project.id);
    useUIStore.getState().setActiveChatId(chat.id);

    renderWithProviders(<ChatView />);

    expect(await screen.findByText("Message store unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry loading messages" })).toBeInTheDocument();
  });
});
