import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HomeView } from "@/app/views/home-view";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  desktop: true,
  listProjects: vi.fn(),
  addProject: vi.fn(),
  listChats: vi.fn(),
  listDurableAttention: vi.fn(),
}));

vi.mock("@/services/tauri", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/tauri")>()),
  isDesktopRuntime: () => mocks.desktop,
}));

vi.mock("@/services/projects", () => ({
  listProjects: mocks.listProjects,
  addProject: mocks.addProject,
}));

vi.mock("@/services/chats", () => ({ listChats: mocks.listChats }));

vi.mock("@/services/ai", () => ({
  listAiProviders: vi.fn().mockResolvedValue([]),
  listProviderModels: vi.fn(),
}));

vi.mock("@/services/durable-agent", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/durable-agent")>()),
  listDurableAttention: mocks.listDurableAttention,
}));

const project = {
  id: "project-1",
  name: "storefront-web",
  rootPath: "/work/storefront-web",
  createdAt: 1,
  updatedAt: 1,
  lastOpenedAt: 1,
};

function makeChat(id: string, title: string) {
  return { id, projectId: project.id, title, createdAt: 1, updatedAt: Date.now() };
}

describe("HomeView", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
    mocks.desktop = true;
    mocks.listProjects.mockReset().mockResolvedValue([project]);
    mocks.addProject.mockReset();
    mocks.listChats.mockReset().mockResolvedValue([]);
    mocks.listDurableAttention.mockReset().mockResolvedValue([]);
  });

  it("starts with the composer and hands the task to a new chat", async () => {
    const user = userEvent.setup();
    useUIStore.getState().setActiveProjectId(project.id);
    useUIStore.getState().setActiveChatId("chat-old");
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    renderWithProviders(<HomeView />);

    expect(
      await screen.findByRole("heading", { name: "New task in storefront-web", level: 1 }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Describe a task"), "Fix the login form");
    await user.click(screen.getByRole("button", { name: "Send message" }));

    const state = useUIStore.getState();
    expect(state.view).toBe("chat");
    expect(state.activeChatId).toBeNull();
    expect(state.taskDraft).toEqual({ content: "Fix the login form", attachments: [] });
    expect(localStorage.getItem("kloster.ui.v1")).not.toContain("Fix the login form");
  });

  it("lists chats that wait for a decision apart from recent ones and opens them", async () => {
    const user = userEvent.setup();
    mocks.listChats.mockResolvedValue([
      makeChat("chat-1", "Validate the login form"),
      makeChat("chat-2", "Explain the checkout"),
    ]);
    mocks.listDurableAttention.mockResolvedValue([
      {
        chatId: "chat-1",
        runId: "run-1",
        status: "awaiting_approval",
        pendingApprovals: 1,
        pendingExecutions: 0,
        unknownCount: 0,
        interrupted: false,
        updatedAt: 1,
      },
    ]);

    renderWithProviders(<HomeView />);

    const waiting = await screen.findByRole("region", { name: "Waiting for you" });
    expect(waiting).toHaveTextContent("Validate the login form");
    expect(waiting).toHaveTextContent("1 decision needed");
    const recent = screen.getByRole("region", { name: "Recent" });
    expect(recent).toHaveTextContent("Explain the checkout");
    expect(recent).not.toHaveTextContent("Validate the login form");

    await user.click(
      within(waiting).getByRole("button", { name: "Review Validate the login form" }),
    );
    expect(useUIStore.getState().view).toBe("chat");
    expect(useUIStore.getState().activeChatId).toBe("chat-1");
  });

  it("shows no empty lists for a project without chats", async () => {
    renderWithProviders(<HomeView />);

    expect(await screen.findByLabelText("Describe a task")).toBeInTheDocument();
    expect(screen.queryByText("Waiting for you")).not.toBeInTheDocument();
    expect(screen.queryByText("Recent")).not.toBeInTheDocument();
  });

  it("shows three first steps without a project and opens the folder dialog", async () => {
    const user = userEvent.setup();
    mocks.listProjects.mockResolvedValue([]);
    mocks.addProject.mockRejectedValueOnce(new Error("The folder is not readable"));

    renderWithProviders(<HomeView />);

    const steps = await screen.findByRole("list", { name: "First steps" });
    expect(within(steps).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByLabelText("Describe a task")).not.toBeInTheDocument();

    await user.click(within(steps).getByRole("button", { name: "Choose folder" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The folder is not readable");

    mocks.addProject.mockResolvedValue(project);
    mocks.listProjects.mockResolvedValue([project]);
    await user.click(within(steps).getByRole("button", { name: "Choose folder" }));
    expect(
      await screen.findByRole("heading", { name: "New task in storefront-web" }),
    ).toBeInTheDocument();
  });

  it("marks the model step done and otherwise leads to settings", async () => {
    const user = userEvent.setup();
    mocks.listProjects.mockResolvedValue([]);

    renderWithProviders(<HomeView />);

    await user.click(await screen.findByRole("button", { name: "Add a key" }));
    expect(useUIStore.getState().view).toBe("settings");

    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Add a key" })).not.toBeInTheDocument();
    });
    expect(screen.getByText("(done)")).toBeInTheDocument();
  });

  it("says plainly that the browser preview cannot run tasks", () => {
    mocks.desktop = false;

    renderWithProviders(<HomeView />);

    expect(
      screen.getByRole("heading", { name: "Kloster runs in the desktop app" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    expect(mocks.listProjects).not.toHaveBeenCalled();
  });
});
