import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModelSelector } from "@/components/chat/model-selector";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  runtime: { desktop: true },
  listAiProviders: vi.fn(),
  listProviderModels: vi.fn(),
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

describe("ModelSelector", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
    mocks.runtime.desktop = true;
    mocks.listAiProviders.mockReset();
    mocks.listProviderModels.mockReset();

    mocks.listAiProviders.mockResolvedValue([
      {
        id: "openai",
        displayName: "OpenAI",
        description: "Official OpenAI API · text streaming",
        capabilities: {
          streaming: true,
          tools: false,
          images: false,
          usage: true,
        },
        configured: true,
        baseUrl: null,
      },
    ]);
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

  it("expands a provider and persists the chosen model", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ModelSelector />);

    await user.click(screen.getByRole("button", { name: /select model/i }));

    const model = await screen.findByRole("menuitem", { name: "Model One" });
    await user.click(model);

    await waitFor(() => {
      expect(useUIStore.getState().selectedModel).toEqual({
        provider: "openai",
        model: "model-1",
        displayName: "Model One",
      });
    });
    expect(screen.getByRole("button", { name: /select model/i })).toHaveTextContent("Model One");
  });
});
