import { trimMessages, type AgentModelMessage } from "@kloster/agent-core";
import { describe, expect, it, vi } from "vitest";
import { toChatMessages } from "@/services/agent-model";

vi.mock("@/services/ai", () => ({
  startCompletionStream: vi.fn(),
}));

describe("agent model message conversion", () => {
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
});
