import { trimMessages, type AgentModelMessage } from "@kloster/agent-core";
import type { AnswerEnd, StreamRequest } from "@kloster/ai-protocol";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { startCompletionStream } from "@/services/ai";
import { createAgentModelCaller, toChatMessages } from "@/services/agent-model";

vi.mock("@/services/ai", () => ({
  startCompletionStream: vi.fn(),
}));

describe("agent model message conversion", () => {
  beforeEach(() => {
    vi.mocked(startCompletionStream).mockReset();
  });

  it("preserves assistant tool calls and tool results for provider payloads", () => {
    const messages: AgentModelMessage[] = [
      { role: "user", content: "Inspect" },
      {
        role: "assistant",
        content: "",
        toolCalls: [
          { id: "call-1", name: "read_file", arguments: { path: "a.ts" } },
          { id: "call-2", name: "read_file", arguments: { path: "b.ts" } },
        ],
      },
      { role: "tool", content: "a", toolCallId: "call-1", toolName: "read_file" },
      { role: "tool", content: "b", toolCallId: "call-2", toolName: "read_file" },
    ];

    expect(toChatMessages(messages)).toEqual([
      { role: "user", content: "Inspect" },
      {
        role: "assistant",
        content: "",
        toolCalls: [
          { id: "call-1", name: "read_file", arguments: { path: "a.ts" } },
          { id: "call-2", name: "read_file", arguments: { path: "b.ts" } },
        ],
      },
      { role: "tool", content: "a", toolCallId: "call-1", toolName: "read_file" },
      { role: "tool", content: "b", toolCallId: "call-2", toolName: "read_file" },
    ]);
  });

  it("converts a safely trimmed history without orphaning tool results", () => {
    const messages: AgentModelMessage[] = [
      { role: "user", content: "goal" },
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "old-call", name: "read_file", arguments: { path: "old.ts" } }],
      },
      { role: "tool", content: "old", toolCallId: "old-call", toolName: "read_file" },
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: "new-call", name: "read_file", arguments: { path: "new.ts" } }],
      },
      { role: "tool", content: "new", toolCallId: "new-call", toolName: "read_file" },
    ];
    const trimmed = trimMessages(messages, 7);
    expect(trimmed.ok).toBe(true);
    if (!trimmed.ok) return;

    const converted = toChatMessages(trimmed.messages);
    expect(converted.map((message) => message.role)).toEqual(["user", "assistant", "tool"]);
    expect(converted[2].toolCallId).toBe("new-call");
    expect(converted.some((message) => message.toolCallId === "old-call")).toBe(false);
  });

  it("does not fall back to a second provider request after provider_timeout", async () => {
    const start = vi.mocked(startCompletionStream);
    start.mockImplementation((_request, onEvent) => {
      onEvent({
        type: "error",
        code: "provider_timeout",
        message: "The provider request timed out; its outcome may be unknown.",
      });
      return {
        requestId: "request-1",
        started: Promise.resolve(),
        cancel: vi.fn().mockResolvedValue(true),
      };
    });
    const caller = createAgentModelCaller({
      provider: "openai",
      model: "gpt-test",
      systemInstructions: "Inspect first.",
      tools: [
        {
          name: "read_file",
          description: "Read a file",
          parameters: { type: "object", properties: {} },
        },
      ],
    });

    await expect(
      caller([{ role: "user", content: "Inspect" }], new AbortController().signal),
    ).rejects.toMatchObject({ code: "provider_timeout" });
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("retries without tools after provider_tools_unsupported and resolves", async () => {
    const start = vi.mocked(startCompletionStream);
    const requests: StreamRequest[] = [];
    start.mockImplementation((request, onEvent) => {
      requests.push(request);
      if (requests.length === 1) {
        onEvent({
          type: "error",
          code: "provider_tools_unsupported",
          message: "The provider rejected native tool calling; retry with the JSON fallback.",
        });
      } else {
        onEvent({ type: "text_delta", text: '{"action":"finish","summary":"Done."}' });
        onEvent({ type: "completed", stopReason: "stop", end: "complete", toolCalls: [] });
      }
      return {
        requestId: `request-${requests.length}`,
        started: Promise.resolve(),
        cancel: vi.fn().mockResolvedValue(true),
      };
    });
    const caller = createAgentModelCaller({
      provider: "openai",
      model: "gpt-test",
      systemInstructions: "Inspect first.",
      fallbackSystemInstructions: "Fallback instructions.",
      tools: [
        {
          name: "read_file",
          description: "Read a file",
          parameters: { type: "object", properties: {} },
        },
      ],
    });

    const response = await caller(
      [{ role: "user", content: "Inspect" }],
      new AbortController().signal,
    );

    expect(response).toEqual({
      text: '{"action":"finish","summary":"Done."}',
      toolCalls: [],
    });
    expect(start).toHaveBeenCalledTimes(2);
    expect(requests[0].tools).toHaveLength(1);
    expect(requests[1].tools).toBeUndefined();
    expect("tools" in requests[1]).toBe(false);
    expect(requests[1].systemInstructions).toBe("Fallback instructions.");
  });

  it("uses an injected startStream instead of the default completion stream", async () => {
    const start = vi.mocked(startCompletionStream);
    const startStream = vi.fn((_request: StreamRequest, onEvent: (event: never) => void) => {
      onEvent({ type: "text_delta", text: "Injected" } as never);
      onEvent({ type: "completed", stopReason: "stop", end: "complete", toolCalls: [] } as never);
      return {
        requestId: "durable-request-1",
        started: Promise.resolve(),
        cancel: vi.fn().mockResolvedValue(true),
      };
    });
    const caller = createAgentModelCaller({
      provider: "openai",
      model: "gpt-test",
      systemInstructions: "Inspect first.",
      startStream: startStream as never,
    });

    const response = await caller(
      [{ role: "user", content: "Inspect" }],
      new AbortController().signal,
    );

    expect(response).toEqual({ text: "Injected", toolCalls: [] });
    expect(startStream).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
  });

  it("tells a finished answer apart from one that was cut off, declined or stopped", async () => {
    const answerThatEnds = (end: AnswerEnd) =>
      createAgentModelCaller({
        provider: "openai",
        model: "gpt-test",
        systemInstructions: "Inspect first.",
        startStream: (_request, onEvent) => {
          onEvent({ type: "text_delta", text: "Part" });
          onEvent({ type: "completed", stopReason: null, end });
          return {
            requestId: "request-1",
            started: Promise.resolve(),
            cancel: vi.fn().mockResolvedValue(true),
          };
        },
      })([{ role: "user", content: "Inspect" }], new AbortController().signal);

    await expect(answerThatEnds("complete")).resolves.toEqual({ text: "Part", toolCalls: [] });
    await expect(answerThatEnds("cut_off")).resolves.toEqual({
      text: "Part",
      toolCalls: [],
      cutOff: true,
    });
    await expect(answerThatEnds("refused")).rejects.toThrow("declined to answer");
    await expect(answerThatEnds("invalid")).rejects.toThrow("not valid");
    await expect(answerThatEnds("cancelled")).rejects.toMatchObject({ name: "AbortError" });
  });

  it("does not fall back when tool fallback is disabled for durable dispatch", async () => {
    const start = vi.mocked(startCompletionStream);
    const startStream = vi.fn((_request: StreamRequest, onEvent: (event: never) => void) => {
      onEvent({
        type: "error",
        code: "provider_tools_unsupported",
        message: "The provider rejected native tool calling.",
      } as never);
      return {
        requestId: "durable-request-1",
        started: Promise.resolve(),
        cancel: vi.fn().mockResolvedValue(true),
      };
    });
    const caller = createAgentModelCaller({
      provider: "openai",
      model: "gpt-test",
      systemInstructions: "Inspect first.",
      fallbackSystemInstructions: "Fallback instructions.",
      allowToolFallback: false,
      startStream: startStream as never,
      tools: [
        {
          name: "read_file",
          description: "Read a file",
          parameters: { type: "object", properties: {} },
        },
      ],
    });

    await expect(
      caller([{ role: "user", content: "Inspect" }], new AbortController().signal),
    ).rejects.toMatchObject({ code: "provider_tools_unsupported" });
    expect(startStream).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
  });
});
