import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderSettings } from "@/components/settings/provider-settings";
import { resetUIStoreForTests } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";
import type { ProviderInfo } from "@kloster/ai-protocol";

const mocks = vi.hoisted(() => ({
  runtime: { desktop: true },
  listAiProviders: vi.fn(),
  listProviderModels: vi.fn(),
  saveProviderKey: vi.fn(),
  saveProviderBaseUrl: vi.fn(),
  removeProviderCredentials: vi.fn(),
  testProvider: vi.fn(),
  startCompletionStream: vi.fn(),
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
  saveProviderKey: mocks.saveProviderKey,
  saveProviderBaseUrl: mocks.saveProviderBaseUrl,
  removeProviderCredentials: mocks.removeProviderCredentials,
  testProvider: mocks.testProvider,
  startCompletionStream: mocks.startCompletionStream,
}));

const baseProvider: ProviderInfo = {
  id: "openai",
  displayName: "OpenAI",
  description: "Official OpenAI API · text streaming",
  capabilities: {
    streaming: true,
    tools: false,
    images: false,
    usage: true,
  },
  configured: false,
  baseUrl: null,
};

describe("ProviderSettings", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
    mocks.runtime.desktop = true;
    mocks.listAiProviders.mockReset();
    mocks.listProviderModels.mockReset();
    mocks.saveProviderKey.mockReset();
    mocks.saveProviderBaseUrl.mockReset();
    mocks.removeProviderCredentials.mockReset();
    mocks.testProvider.mockReset();
    mocks.startCompletionStream.mockReset();

    mocks.saveProviderKey.mockResolvedValue(undefined);
    mocks.saveProviderBaseUrl.mockResolvedValue({ baseUrl: null, keyRemoved: false });
    mocks.testProvider.mockResolvedValue({
      provider: "openai",
      ok: true,
      modelCount: 1,
      message: "Connection verified. 1 model available.",
    });
    mocks.listProviderModels.mockResolvedValue({
      provider: "openai",
      models: [
        {
          id: "model-1",
          displayName: "Model One",
          contextWindow: null,
          maxOutputTokens: null,
          supportsStreaming: null,
          chatCapable: null,
        },
      ],
      fetchedAt: Date.now(),
      cached: true,
    });
  });

  it("saves a key, tests the provider, and clears the password field", async () => {
    const user = userEvent.setup();
    mocks.listAiProviders
      .mockResolvedValueOnce([baseProvider])
      .mockResolvedValue([{ ...baseProvider, configured: true }]);

    renderWithProviders(<ProviderSettings />);

    await user.click(await screen.findByRole("button", { name: "Connect" }));
    await user.type(screen.getByLabelText("OpenAI API key"), "sk-test-key");
    await user.click(screen.getByRole("button", { name: "Save & test" }));

    await waitFor(() => {
      expect(mocks.saveProviderKey).toHaveBeenCalledWith("openai", "sk-test-key");
    });
    expect(mocks.testProvider).toHaveBeenCalledWith("openai");
    expect(await screen.findByText(/Connection verified/i)).toBeInTheDocument();
    expect(await screen.findByText("Key stored")).toBeInTheDocument();
    expect(screen.queryByLabelText("OpenAI API key")).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("sk-test-key")).not.toBeInTheDocument();
  });

  it("says when a new server address removed the stored key", async () => {
    const user = userEvent.setup();
    const compatible = {
      ...baseProvider,
      id: "openai-compatible" as const,
      displayName: "OpenAI-compatible",
      configured: true,
      baseUrl: "https://old.example/v1",
    };
    mocks.listAiProviders.mockResolvedValue([compatible]);
    mocks.saveProviderBaseUrl.mockResolvedValue({
      baseUrl: "https://new.example/v1",
      keyRemoved: true,
    });
    mocks.testProvider.mockRejectedValue(new Error("The provider rejected the API key."));

    renderWithProviders(<ProviderSettings />);

    await user.click(await screen.findByRole("button", { name: "Update credentials" }));
    const address = screen.getByLabelText("OpenAI-compatible base URL");
    await user.clear(address);
    await user.type(address, "https://new.example/v1");
    await user.click(screen.getByRole("button", { name: "Save & test" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /stored API key was removed.*provider rejected the API key/i,
    );
    expect(mocks.saveProviderKey).not.toHaveBeenCalled();
  });

  it("renders a credential-vault error", async () => {
    mocks.listAiProviders.mockRejectedValue(new Error("Credential vault unavailable"));

    renderWithProviders(<ProviderSettings />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Credential vault unavailable");
  });

  it("explains that provider setup needs the desktop runtime", () => {
    mocks.runtime.desktop = false;
    renderWithProviders(<ProviderSettings />);

    expect(screen.getByText(/stored by the native desktop app/i)).toBeInTheDocument();
    expect(mocks.listAiProviders).not.toHaveBeenCalled();
  });
});
