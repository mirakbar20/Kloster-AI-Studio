import type { ModelInfo, ProviderId } from "@kloster/ai-protocol";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReasoningMenu } from "@/components/chat/reasoning-menu";
import { taskCostOf } from "@/lib/reasoning";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({ listProviderModels: vi.fn() }));

vi.mock("@/services/tauri", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/tauri")>()),
  isDesktopRuntime: () => true,
}));

vi.mock("@/services/ai", () => ({
  listAiProviders: vi.fn(),
  listProviderModels: mocks.listProviderModels,
}));

const model: ModelInfo = {
  id: "a/thinker",
  displayName: "Thinker",
  contextWindow: null,
  maxOutputTokens: null,
  supportsStreaming: true,
  chatCapable: true,
  taskCost: 370_000,
  reasoning: {
    levels: [
      { level: "low", taskCost: 333_000 },
      { level: "medium", taskCost: 370_000 },
      { level: "high", taskCost: 740_000 },
    ],
    standard: "medium",
  },
};

function open(provider: ProviderId, entry: ModelInfo) {
  mocks.listProviderModels.mockResolvedValue({
    provider,
    models: [entry],
    fetchedAt: Date.now(),
    cached: true,
  });
  useUIStore.setState({
    selectedModel: { provider, model: entry.id, displayName: entry.displayName },
  });
  renderWithProviders(<ReasoningMenu />);
}

describe("ReasoningMenu", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
    useUIStore.setState({ language: "en" });
    mocks.listProviderModels.mockReset();
  });

  it("shows a rate for each level and keeps the chosen one", async () => {
    const user = userEvent.setup();
    open("kloster", model);

    await user.click(await screen.findByRole("button", { name: "Reasoning: Medium" }));
    expect(screen.getByRole("menuitemradio", { name: /^Medium/ })).toBeChecked();
    await user.click(screen.getByRole("menuitemradio", { name: /High.*2x/ }));
    expect(useUIStore.getState().selectedModel?.reasoning).toBe("high");

    // The usual level is not sent, so the service goes on deciding it.
    await user.click(screen.getByRole("button", { name: "Reasoning: High" }));
    await user.click(screen.getByRole("menuitemradio", { name: /^Medium/ }));
    expect(useUIStore.getState().selectedModel?.reasoning).toBeUndefined();
  });

  it("is missing for a model without levels", async () => {
    open("openrouter", { ...model, reasoning: null });
    await waitFor(() => expect(mocks.listProviderModels).toHaveBeenCalled());
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("is missing for services that do not name their levels", () => {
    open("anthropic", model);
    expect(mocks.listProviderModels).not.toHaveBeenCalled();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("taskCostOf", () => {
  it("follows the level and falls back to the usual cost", () => {
    expect(taskCostOf(model, "high")).toBe(740_000);
    expect(taskCostOf(model, undefined)).toBe(370_000);
    expect(taskCostOf(model, "max")).toBe(370_000);
    expect(taskCostOf({ ...model, reasoning: null }, "high")).toBe(370_000);
    expect(taskCostOf(undefined, "high")).toBeNull();
  });
});
