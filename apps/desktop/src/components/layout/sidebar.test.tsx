import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "@/components/layout/sidebar";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";
import type { Project } from "@/types/project";

const mocks = vi.hoisted(() => ({
  runtime: { desktop: true },
  listAiProviders: vi.fn(),
  listProviderModels: vi.fn(),
  listProjects: vi.fn(),
  listChats: vi.fn(),
  searchMessages: vi.fn(),
}));

vi.mock("@/services/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/tauri")>();

  return {
    ...actual,
    isDesktopRuntime: () => mocks.runtime.desktop,
  };
});

vi.mock("@/services/ai", () => ({
  listAiProviders: mocks.listAiProviders,
  listProviderModels: mocks.listProviderModels,
  saveProviderKey: vi.fn(),
  saveProviderBaseUrl: vi.fn(),
  removeProviderCredentials: vi.fn(),
  testProvider: vi.fn(),
  startCompletionStream: vi.fn(),
}));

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
  createChat: vi.fn(),
  deleteChat: vi.fn(),
  renameChat: vi.fn(),
}));

vi.mock("@/services/messages", () => ({
  listMessages: vi.fn(),
  appendMessage: vi.fn(),
  deleteMessage: vi.fn(),
  searchMessages: mocks.searchMessages,
}));

const project: Project = {
  id: "project-1",
  name: "Demo",
  rootPath: "D:\\work\\demo",
  createdAt: 1,
  updatedAt: 2,
  lastOpenedAt: 2,
};

function provider(
  id: "openai" | "anthropic" | "google" | "openai-compatible",
  configured: boolean,
) {
  return {
    id,
    displayName: id === "openai" ? "OpenAI" : "Anthropic",
    description: "Provider",
    capabilities: { streaming: true, tools: false, images: false, usage: true },
    configured,
    baseUrl: null,
  };
}

describe("Sidebar", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
    mocks.runtime.desktop = true;
    mocks.listAiProviders.mockReset();
    mocks.listProviderModels.mockReset();
    mocks.listProjects.mockReset();
    mocks.listChats.mockReset();
    mocks.searchMessages.mockReset();

    mocks.listAiProviders.mockResolvedValue([provider("openai", true)]);
    mocks.listProviderModels.mockResolvedValue({
      provider: "openai",
      models: [],
      fetchedAt: Date.now(),
      cached: true,
    });
    mocks.listProjects.mockResolvedValue([project]);
    mocks.listChats.mockResolvedValue([]);
    mocks.searchMessages.mockResolvedValue([]);
  });

  it("starts a new task from the sidebar action", async () => {
    const user = userEvent.setup();
    useUIStore.getState().setActiveProjectId(project.id);
    useUIStore.getState().setActiveChatId("chat-1");
    useUIStore.getState().setView("projects");
    useUIStore.getState().setMobileSidebarOpen(true);

    renderWithProviders(<Sidebar />);

    await user.click(screen.getByRole("button", { name: /New task/ }));

    expect(useUIStore.getState().view).toBe("chat");
    expect(useUIStore.getState().activeChatId).toBeNull();
    expect(useUIStore.getState().mobileSidebarOpen).toBe(false);
    expect(useUIStore.getState().activeProjectId).toBe(project.id);
  });

  it("shows the selected model and its connected provider, then opens settings", async () => {
    const user = userEvent.setup();
    useUIStore.getState().setActiveProjectId(project.id);
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    renderWithProviders(<Sidebar />);

    expect(await screen.findByText("Model One")).toBeInTheDocument();
    expect(screen.getByText("OpenAI connected")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Model One/ }));
    expect(useUIStore.getState().view).toBe("settings");
  });

  it("shows no model selected when a provider is connected", async () => {
    renderWithProviders(<Sidebar />);

    expect(await screen.findByText("No model selected")).toBeInTheDocument();
    expect(screen.getByText("1 provider connected")).toBeInTheDocument();
  });

  it("shows no provider connected when no provider is configured", async () => {
    mocks.listAiProviders.mockResolvedValue([provider("openai", false)]);

    renderWithProviders(<Sidebar />);

    expect(await screen.findByText("No provider connected")).toBeInTheDocument();
    expect(screen.getByText("Add a provider key in settings")).toBeInTheDocument();
  });

  it("reports a stale selected model whose provider is not connected", async () => {
    mocks.listAiProviders.mockResolvedValue([provider("anthropic", false)]);
    useUIStore.getState().setSelectedModel({
      provider: "anthropic",
      model: "claude-test",
      displayName: "Claude Test",
    });

    renderWithProviders(<Sidebar />);

    expect(await screen.findByText("Selected model unavailable")).toBeInTheDocument();
    expect(screen.getByText("Anthropic not connected")).toBeInTheDocument();
    expect(screen.queryByText("Claude Test")).not.toBeInTheDocument();
  });

  it("waits for provider status before claiming a model is connected", async () => {
    let resolveProviders: (value: unknown[]) => void = () => {};
    mocks.listAiProviders.mockReturnValue(
      new Promise((resolve) => {
        resolveProviders = resolve;
      }),
    );
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    renderWithProviders(<Sidebar />);

    expect(await screen.findByText("Checking providers…")).toBeInTheDocument();

    resolveProviders([provider("openai", true)]);

    await waitFor(() => {
      expect(screen.getByText("Model One")).toBeInTheDocument();
    });
  });
});
