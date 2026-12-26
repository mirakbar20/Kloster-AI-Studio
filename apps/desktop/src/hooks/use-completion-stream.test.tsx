import type { SelectedModel } from "@kloster/ai-protocol";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCompletionStream } from "@/hooks/use-completion-stream";

const mocks = vi.hoisted(() => ({
  send: { current: null as ((event: unknown) => void) | null },
  appendMessage: vi.fn(),
}));

vi.mock("@/services/ai", async (original) => ({
  ...(await original<object>()),
  startCompletionStream: (_request: unknown, onEvent: (event: unknown) => void) => {
    mocks.send.current = onEvent;
    return { started: Promise.resolve(), cancel: async () => true };
  },
}));
vi.mock("@/services/messages", async (original) => ({
  ...(await original<object>()),
  appendMessage: mocks.appendMessage,
}));

const frames: FrameRequestCallback[] = [];

beforeEach(() => {
  frames.length = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  mocks.appendMessage.mockReset().mockImplementation(async (message: object) => ({
    ...message,
    id: "saved",
    createdAt: 1,
  }));
});

afterEach(() => vi.unstubAllGlobals());

it("draws the pieces of one frame together and saves all of them", async () => {
  const client = new QueryClient();
  const { result } = renderHook(() => useCompletionStream(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  const send = (event: object) => act(async () => mocks.send.current?.(event));

  act(() =>
    result.current.start({
      chatId: "chat",
      projectId: "project",
      systemInstructions: "",
      messages: [],
      selected: { provider: "openai", model: "m", displayName: "M" } as unknown as SelectedModel,
    }),
  );
  await send({ type: "text_delta", text: "Hel" });
  await send({ type: "text_delta", text: "lo" });

  expect(frames).toHaveLength(1);
  expect(result.current.streaming?.text).toBe("");
  act(() => frames[0](0));
  expect(result.current.streaming?.text).toBe("Hello");

  // The end arrives before the next frame: the saved answer still has every piece.
  await send({ type: "text_delta", text: "!" });
  await send({ type: "completed", end: "complete" });
  act(() => frames[1](0));

  expect(mocks.appendMessage).toHaveBeenCalledWith(expect.objectContaining({ content: "Hello!" }));
  expect(result.current.streaming).toBeNull();
});
