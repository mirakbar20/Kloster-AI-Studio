import type { SelectedModel, StreamRequest } from "@kloster/ai-protocol";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCompletionStream } from "@/hooks/use-completion-stream";

const mocks = vi.hoisted(() => ({
  send: { current: null as ((event: unknown) => void) | null },
  appendMessage: vi.fn(),
  readProjectRules: vi.fn(),
  requests: [] as StreamRequest[],
}));

vi.mock("@/services/ai", async (original) => ({
  ...(await original<object>()),
  startCompletionStream: (request: StreamRequest, onEvent: (event: unknown) => void) => {
    mocks.requests.push(request);
    mocks.send.current = onEvent;
    return { started: Promise.resolve(), cancel: async () => true };
  },
}));
vi.mock("@/services/model-memory", async (original) => ({
  ...(await original<object>()),
  readModelMemory: async () => ({ contextChars: 10_000, answerTokens: 100 }),
}));
vi.mock("@/services/project-rules", async (original) => ({
  ...(await original<object>()),
  readProjectRules: mocks.readProjectRules,
}));
vi.mock("@/services/messages", async (original) => ({
  ...(await original<object>()),
  appendMessage: mocks.appendMessage,
}));

const frames: FrameRequestCallback[] = [];

beforeEach(() => {
  frames.length = 0;
  mocks.requests.length = 0;
  mocks.readProjectRules.mockReset().mockResolvedValue(null);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  mocks.appendMessage.mockReset().mockImplementation(async (message: object) => ({
    ...message,
    id: "saved",
    createdAt: 1,
  }));
});

afterEach(() => vi.unstubAllGlobals());

const selected = { provider: "openai", model: "m", displayName: "M" } as SelectedModel;

function renderStream() {
  const client = new QueryClient();
  const { result } = renderHook(() => useCompletionStream(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  const ask = (chatId: string) =>
    act(async () =>
      result.current.start({
        chatId,
        projectId: "project",
        systemInstructions: "Be kind.",
        messages: [{ role: "user", content: "Why?" }],
        selected,
      }),
    );
  return { result, ask };
}

it("draws the pieces of one frame together and saves all of them", async () => {
  const { result, ask } = renderStream();
  const send = (event: object) => act(async () => mocks.send.current?.(event));

  await ask("chat");
  await send({ type: "text_delta", text: "Hel" });
  await send({ type: "text_delta", text: "lo" });

  expect(frames).toHaveLength(1);
  expect(result.current.streaming.chat?.text).toBe("");
  act(() => frames[0](0));
  expect(result.current.streaming.chat?.text).toBe("Hello");

  // The end arrives before the next frame: the saved answer still has every piece.
  await send({ type: "text_delta", text: "!" });
  await send({ type: "completed", end: "complete" });
  act(() => frames[1](0));

  expect(mocks.appendMessage).toHaveBeenCalledWith(expect.objectContaining({ content: "Hello!" }));
  expect(result.current.streaming).toEqual({});
});

it("answers in two chats at once and stops only the one that is asked for", async () => {
  const { result, ask } = renderStream();
  await ask("one");
  const sendOne = mocks.send.current;
  await ask("two");
  expect(Object.keys(result.current.streaming)).toEqual(["one", "two"]);

  await act(async () => mocks.send.current?.({ type: "completed", end: "complete" }));
  expect(Object.keys(result.current.streaming)).toEqual(["one"]);
  expect(result.current.isActive("one")).toBe(true);
  await act(async () => sendOne?.({ type: "completed", end: "complete" }));
  expect(mocks.appendMessage.mock.calls.map(([message]) => message.chatId)).toEqual(["two", "one"]);
});

it("sends the rules of the project along, and answers without them when they cannot be read", async () => {
  const { ask } = renderStream();
  mocks.readProjectRules.mockResolvedValueOnce({
    file: "AGENTS.md",
    text: "Use tabs.",
    truncated: false,
  });
  await ask("one");
  expect(mocks.requests[0].systemInstructions).toMatch(/^Be kind\.[^]*Use tabs\./);
  mocks.readProjectRules.mockRejectedValueOnce(new Error("no folder"));
  await ask("two");
  expect(mocks.requests[1]).toMatchObject({
    systemInstructions: "Be kind.",
    settings: { maxTokens: 100 },
  });
});

it("sends nothing when the person stops before the request is ready", async () => {
  const { result, ask } = renderStream();
  let ready = (_rules: null) => {};
  mocks.readProjectRules.mockReturnValueOnce(new Promise((resolve) => (ready = resolve)));
  await ask("one");
  act(() => result.current.stop("one"));
  await act(async () => ready(null));

  expect(mocks.requests).toHaveLength(0);
  expect(mocks.appendMessage).toHaveBeenCalledWith(
    expect.objectContaining({ chatId: "one", status: "cancelled" }),
  );
  expect(result.current.streaming).toEqual({});
});
