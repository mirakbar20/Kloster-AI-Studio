import type { AiEvent, StreamRequest } from "@kloster/ai-protocol";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  listAiProviders,
  listProviderModels,
  removeProviderCredentials,
  saveProviderBaseUrl,
  saveProviderKey,
  startCompletionStream,
  testProvider,
} from "@/services/ai";
import { DesktopOnlyError } from "@/services/tauri";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  channels: [] as Array<{ onmessage: ((event: unknown) => void) | null }>,
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: mocks.invoke,
  Channel: class {
    onmessage: ((event: unknown) => void) | null = null;

    constructor() {
      mocks.channels.push(this);
    }
  },
}));

function setDesktopRuntime(enabled: boolean) {
  if (enabled) {
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      configurable: true,
      value: {},
    });
  } else {
    Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
  }
}

describe("AI desktop services", () => {
  beforeEach(() => {
    setDesktopRuntime(true);
    mocks.invoke.mockReset();
    mocks.invoke.mockResolvedValue(undefined);
    mocks.channels.length = 0;
    vi.stubGlobal("crypto", { randomUUID: () => "request-1" });
  });

  it("rejects provider commands outside the desktop runtime", async () => {
    setDesktopRuntime(false);

    await expect(listAiProviders()).rejects.toBeInstanceOf(DesktopOnlyError);
    await expect(testProvider("openai")).rejects.toBeInstanceOf(DesktopOnlyError);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("invokes provider and model commands with typed payloads", async () => {
    await listAiProviders();
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_ai_providers", undefined);

    await saveProviderKey("openai", "sk-test");
    expect(mocks.invoke).toHaveBeenLastCalledWith("save_provider_key", {
      provider: "openai",
      apiKey: "sk-test",
    });

    await saveProviderBaseUrl("openai-compatible", "http://localhost:11434/v1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("save_provider_base_url", {
      provider: "openai-compatible",
      baseUrl: "http://localhost:11434/v1",
    });

    await testProvider("anthropic");
    expect(mocks.invoke).toHaveBeenLastCalledWith("test_provider", {
      provider: "anthropic",
    });

    await listProviderModels("google", true);
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_provider_models", {
      provider: "google",
      refresh: true,
    });

    await removeProviderCredentials("google");
    expect(mocks.invoke).toHaveBeenLastCalledWith("remove_provider_credentials", {
      provider: "google",
    });
  });

  it("wires a Tauri channel for streamed events and cancellation", async () => {
    const request: StreamRequest = {
      provider: "openai",
      model: "model-1",
      messages: [{ role: "user", content: "hello" }],
    };
    const events: AiEvent[] = [];

    const handle = startCompletionStream(request, (event) => {
      events.push(event);
    });

    expect(handle.requestId).toBe("request-1");
    const args = mocks.invoke.mock.calls[0][1] as {
      requestId: string;
      request: StreamRequest;
      onEvent: unknown;
    };
    expect(args.requestId).toBe("request-1");
    expect(args.request).toEqual(request);
    expect(args.onEvent).toBe(mocks.channels[0]);

    mocks.channels[0].onmessage?.({
      type: "text_delta",
      text: "Hi",
    });
    expect(events).toEqual([{ type: "text_delta", text: "Hi" }]);

    await handle.started;

    mocks.invoke.mockResolvedValueOnce(true);
    await expect(handle.cancel()).resolves.toBe(true);
    expect(mocks.invoke).toHaveBeenLastCalledWith("cancel_stream", {
      requestId: "request-1",
    });
  });
});
