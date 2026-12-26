import type { ProviderId, ProviderInfo } from "@kloster/ai-protocol";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectForm } from "@/components/models/connect-form";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  saveProviderKey: vi.fn(),
  saveProviderBaseUrl: vi.fn(),
  testProvider: vi.fn(),
  startOpenrouterSignIn: vi.fn(),
}));

vi.mock("@/services/ai", () => mocks);

const provider = (id: ProviderId): ProviderInfo => ({
  id,
  displayName: id,
  description: "",
  capabilities: { streaming: true, tools: true, images: false, usage: true },
  configured: false,
  baseUrl: null,
});

describe("ConnectForm", () => {
  const onConnected = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.saveProviderKey.mockResolvedValue(undefined);
    mocks.saveProviderBaseUrl.mockResolvedValue({ baseUrl: null, keyRemoved: false });
    mocks.testProvider.mockResolvedValue({ ok: true, modelCount: 2, message: "" });
  });

  it("finds the models of Ollama without a key", async () => {
    renderWithProviders(<ConnectForm provider={provider("ollama")} onConnected={onConnected} />);
    expect(screen.queryByRole("textbox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Find my models" }));

    await waitFor(() => expect(onConnected).toHaveBeenCalled());
    expect(mocks.testProvider).toHaveBeenCalledWith("ollama");
    expect(mocks.saveProviderKey).not.toHaveBeenCalled();
  });

  it("says that Ollama is not running", async () => {
    mocks.testProvider.mockRejectedValue({ code: "ollama_not_running", message: "raw" });
    renderWithProviders(<ConnectForm provider={provider("ollama")} onConnected={onConnected} />);
    await userEvent.click(screen.getByRole("button", { name: "Find my models" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Ollama is not running.");
    expect(onConnected).not.toHaveBeenCalled();
  });

  it("signs in to OpenRouter in the browser", async () => {
    let finish = () => {};
    mocks.startOpenrouterSignIn.mockReturnValue({
      done: new Promise<void>((resolve) => {
        finish = resolve;
      }),
      cancel: vi.fn().mockResolvedValue(true),
    });
    renderWithProviders(
      <ConnectForm provider={provider("openrouter")} onConnected={onConnected} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Sign in with OpenRouter" }));
    expect(screen.getByRole("status")).toHaveTextContent("Finish signing in in your browser");
    expect(mocks.testProvider).not.toHaveBeenCalled();

    finish();
    await waitFor(() => expect(onConnected).toHaveBeenCalled());
    expect(mocks.testProvider).toHaveBeenCalledWith("openrouter");
  });

  it("stops waiting for the browser quietly, on request and when it is closed", async () => {
    let fail = (_: unknown) => {};
    const cancel = vi.fn(() => {
      fail({ code: "sign_in_cancelled", message: "raw" });
      return Promise.resolve(true);
    });
    mocks.startOpenrouterSignIn.mockImplementation(() => ({
      done: new Promise<void>((_, reject) => {
        fail = reject;
      }),
      cancel,
    }));
    const { unmount } = renderWithProviders(
      <ConnectForm provider={provider("openrouter")} onConnected={onConnected} />,
    );
    const signIn = screen.getByRole("button", { name: "Sign in with OpenRouter" });
    await userEvent.click(signIn);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(signIn).toBeEnabled());
    expect(screen.queryByRole("alert")).toBeNull();

    await userEvent.click(signIn);
    unmount();
    expect(cancel).toHaveBeenCalledTimes(2);
  });

  it("fills in the address of a known service", async () => {
    renderWithProviders(
      <ConnectForm provider={provider("openai-compatible")} onConnected={onConnected} />,
    );
    await userEvent.selectOptions(screen.getByLabelText("Service"), "DeepSeek");
    expect(screen.getByLabelText("Server address")).toHaveValue("https://api.deepseek.com");
    expect(screen.getByText("platform.deepseek.com/api_keys")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/key/i), "typed-key");
    await userEvent.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(onConnected).toHaveBeenCalled());
    expect(mocks.saveProviderBaseUrl).toHaveBeenCalledWith(
      "openai-compatible",
      "https://api.deepseek.com",
    );
  });
});
