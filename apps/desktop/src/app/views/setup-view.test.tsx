import type { ProviderInfo } from "@kloster/ai-protocol";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/app/app-shell";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  listProjects: vi.fn(),
  addProject: vi.fn(),
  listAiProviders: vi.fn(),
  saveProviderKey: vi.fn(),
  saveProviderBaseUrl: vi.fn(),
  testProvider: vi.fn(),
  listProviderModels: vi.fn(),
  setSystemDialogLanguage: vi.fn(),
}));

vi.mock("@/services/system-dialogs", () => ({
  setSystemDialogLanguage: mocks.setSystemDialogLanguage,
}));

vi.mock("@/services/tauri", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/tauri")>()),
  isDesktopRuntime: () => true,
}));

vi.mock("@/services/projects", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/projects")>()),
  listProjects: mocks.listProjects,
  addProject: mocks.addProject,
}));

vi.mock("@/services/chats", () => ({ listChats: vi.fn().mockResolvedValue([]) }));

vi.mock("@/services/durable-agent", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/durable-agent")>()),
  listDurableAttention: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/services/ai", () => ({
  listAiProviders: mocks.listAiProviders,
  saveProviderKey: mocks.saveProviderKey,
  saveProviderBaseUrl: mocks.saveProviderBaseUrl,
  testProvider: mocks.testProvider,
  listProviderModels: mocks.listProviderModels,
}));

const project = {
  id: "project-1",
  name: "storefront-web",
  rootPath: "/work/storefront-web",
  createdAt: 1,
  updatedAt: 1,
  lastOpenedAt: 1,
};

function provider(id: ProviderInfo["id"], configured = false): ProviderInfo {
  return {
    id,
    displayName: id,
    description: "",
    capabilities: {} as ProviderInfo["capabilities"],
    configured,
    baseUrl: null,
  };
}

function model(id: string) {
  return {
    id,
    displayName: id,
    contextWindow: null,
    maxOutputTokens: null,
    supportsStreaming: true,
    chatCapable: true,
  };
}

const TYPED_KEY = "typed-key-for-this-test";

describe("first run", () => {
  let configured: boolean;

  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
    configured = false;
    mocks.listProjects.mockReset().mockResolvedValue([]);
    mocks.addProject.mockReset().mockImplementation(() => {
      mocks.listProjects.mockResolvedValue([project]);
      return Promise.resolve(project);
    });
    mocks.listAiProviders
      .mockReset()
      .mockImplementation(() =>
        Promise.resolve([provider("openai"), provider("anthropic", configured)]),
      );
    mocks.saveProviderKey.mockReset().mockResolvedValue(undefined);
    mocks.saveProviderBaseUrl.mockReset();
    mocks.testProvider.mockReset().mockImplementation(() => {
      configured = true;
      return Promise.resolve({ provider: "anthropic", ok: true, modelCount: 2, message: "" });
    });
    mocks.listProviderModels.mockReset().mockResolvedValue({
      provider: "anthropic",
      models: [model("claude-haiku-9"), model("claude-sonnet-9")],
      fetchedAt: 1,
      cached: false,
    });
  });

  it("leads from a folder and a key to the first task", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppShell />);

    const steps = await screen.findByRole("list", { name: "Setup steps" });
    expect(within(steps).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByRole("complementary", { name: "Primary navigation" })).toBeNull();
    expect(screen.queryByLabelText(/key$/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Choose folder" }));
    expect(await screen.findByText("/work/storefront-web")).toBeInTheDocument();

    await user.click(await screen.findByRole("radio", { name: /Claude/ }));
    const key = screen.getByLabelText("Anthropic key");
    expect(key).toHaveAttribute("type", "password");
    expect(key).toHaveValue("");
    await user.type(key, TYPED_KEY);
    await user.click(screen.getByRole("button", { name: "Connect" }));

    expect(await screen.findByText("Connected. 2 models available.")).toBeInTheDocument();
    expect(mocks.saveProviderKey).toHaveBeenCalledExactlyOnceWith("anthropic", TYPED_KEY);
    expect(document.body.innerHTML).not.toContain(TYPED_KEY);
    expect(JSON.stringify(localStorage)).not.toContain(TYPED_KEY);
    expect(screen.getByRole("combobox", { name: "Model" })).toHaveValue("claude-sonnet-9");

    await user.click(screen.getByRole("button", { name: "Use this model" }));

    expect(
      await screen.findByRole("heading", { name: "New task in storefront-web" }),
    ).toBeInTheDocument();
    expect(useUIStore.getState()).toMatchObject({
      setupDone: true,
      selectedModel: { provider: "anthropic", model: "claude-sonnet-9" },
    });
  });

  it("clears a key that the service refuses and says why", async () => {
    mocks.listProjects.mockResolvedValue([project]);
    mocks.testProvider.mockResolvedValue({
      provider: "openai",
      ok: false,
      modelCount: 0,
      message: "The key was refused.",
    });
    const user = userEvent.setup();
    renderWithProviders(<AppShell />);

    const key = await screen.findByLabelText("OpenAI key");
    await user.click(screen.getByRole("button", { name: "Connect" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Paste a key first.");
    expect(mocks.saveProviderKey).not.toHaveBeenCalled();

    await user.type(key, TYPED_KEY);
    await user.click(screen.getByRole("button", { name: "Connect" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("The key was refused."));
    expect(screen.getByLabelText("OpenAI key")).toHaveValue("");
    expect(useUIStore.getState().setupDone).toBe(false);
  });

  it("names a password vault that cannot be used and goes on once it can", async () => {
    const user = userEvent.setup();
    mocks.listProjects.mockResolvedValue([project]);
    mocks.listAiProviders.mockRejectedValue({ code: "vault_error", message: "vault" });
    renderWithProviders(<AppShell />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your computer's password vault could not be used. Check that it is unlocked.",
    );
    const attempts = mocks.listAiProviders.mock.calls.length;

    mocks.listAiProviders.mockResolvedValue([provider("anthropic")]);
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByLabelText("Anthropic key")).toBeInTheDocument();
    expect(mocks.listAiProviders).toHaveBeenCalledTimes(attempts + 1);
  });

  it("can be skipped and changes its language at once", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppShell />);

    await user.click(await screen.findByRole("button", { name: "Русский" }));
    expect(
      screen.getByRole("heading", { name: "Подготовим Kloster к работе с вашим кодом" }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("ru");
    expect(mocks.setSystemDialogLanguage).toHaveBeenLastCalledWith("ru");

    await user.click(screen.getByRole("button", { name: "Пропустить пока" }));
    expect(screen.getByRole("complementary", { name: "Основное меню" })).toBeInTheDocument();
    expect(await screen.findByRole("list", { name: "Шаги подготовки" })).toBeInTheDocument();
    expect(useUIStore.getState()).toMatchObject({ setupDone: true, language: "ru" });
  });

  it("does not come back for someone who already works with Kloster", async () => {
    configured = true;
    mocks.listProjects.mockResolvedValue([project]);
    useUIStore.setState({
      selectedModel: { provider: "anthropic", model: "claude-sonnet-9", displayName: "Sonnet" },
    });
    renderWithProviders(<AppShell />);

    expect(
      await screen.findByRole("heading", { name: "New task in storefront-web" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Setup steps" })).not.toBeInTheDocument();
  });
});
