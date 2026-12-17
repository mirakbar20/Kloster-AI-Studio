import {
  parseAgentAction,
  runAgentLoop,
  type AgentLoopEvent,
  type AgentModelMessage,
  type AgentToolDefinition,
} from "@kloster/agent-core";
import { describe, expect, it, vi } from "vitest";

const tool: AgentToolDefinition = {
  name: "read_file",
  description: "Read a project file.",
};

describe("agent-core", () => {
  it("parses fenced JSON actions and validates tool names", () => {
    const finish = parseAgentAction('```json\n{"action":"finish","summary":"Done."}\n```', [
      tool.name,
    ]);
    expect(finish).toEqual({
      ok: true,
      action: { action: "finish", summary: "Done." },
    });

    const invalidTool = parseAgentAction('{"action":"tool","tool":"write_file","input":{}}', [
      tool.name,
    ]);
    expect(invalidTool.ok).toBe(false);

    const invalidJson = parseAgentAction("not json", [tool.name]);
    expect(invalidJson.ok).toBe(false);
  });

  it("plans, executes a tool, and finishes within the step budget", async () => {
    const outputs = [
      JSON.stringify({ action: "plan", steps: ["Inspect auth", "Summarize"] }),
      JSON.stringify({
        action: "tool",
        tool: "read_file",
        input: { path: "src/auth.ts" },
      }),
      JSON.stringify({ action: "finish", summary: "Auth uses bearer tokens." }),
    ];
    const calls: AgentModelMessage[][] = [];
    const events: AgentLoopEvent[] = [];
    const executeTool = vi.fn(async () => ({
      ok: true,
      content: "export const token = 'test';",
    }));
    const signal = new AbortController().signal;
    let outputIndex = 0;

    const result = await runAgentLoop({
      goal: "Inspect auth",
      projectContext: "Demo project",
      tools: [tool],
      signal,
      callModel: async (messages) => {
        calls.push(messages.map((message) => ({ ...message })));
        const output = outputs[outputIndex];
        outputIndex += 1;
        return output ?? JSON.stringify({ action: "finish", summary: "Done." });
      },
      executeTool,
      onEvent: (event) => {
        events.push(event);
      },
    });

    expect(result.status).toBe("completed");
    expect(result.summary).toBe("Auth uses bearer tokens.");
    expect(executeTool).toHaveBeenCalledWith(
      "read_file",
      { path: "src/auth.ts" },
      expect.any(AbortSignal),
    );
    expect(events.map((event) => event.kind)).toEqual(["plan", "tool", "finish"]);
    expect(calls[2].some((message) => message.content.includes("bearer"))).toBe(false);
    expect(calls[2].some((message) => message.content.includes("Tool read_file result"))).toBe(
      true,
    );
  });

  it("executes native tool calls and finishes with a native finish call", async () => {
    const calls: AgentModelMessage[][] = [];
    const events: AgentLoopEvent[] = [];
    const executeTool = vi.fn(async () => ({ ok: true, content: "file body" }));
    const signal = new AbortController().signal;
    let turn = 0;

    const result = await runAgentLoop({
      goal: "Read the file",
      projectContext: "",
      tools: [tool],
      signal,
      nativeTools: true,
      callModel: async (messages) => {
        calls.push(messages.map((message) => ({ ...message })));
        turn += 1;
        return turn === 1
          ? {
              text: "",
              toolCalls: [{ id: "call-1", name: "read_file", arguments: { path: "a.ts" } }],
            }
          : {
              text: "",
              toolCalls: [
                { id: "finish-1", name: "finish", arguments: { summary: "Read complete." } },
              ],
            };
      },
      executeTool,
      onEvent: (event) => {
        events.push(event);
      },
    });

    expect(result.status).toBe("completed");
    expect(result.summary).toBe("Read complete.");
    expect(executeTool).toHaveBeenCalledWith(
      "read_file",
      { path: "a.ts" },
      expect.any(AbortSignal),
    );
    expect(events.map((event) => event.kind)).toEqual(["tool", "finish"]);
    expect(
      calls[1].some((message) => message.role === "assistant" && message.toolCalls?.length),
    ).toBe(true);
    expect(
      calls[1].some((message) => message.role === "tool" && message.toolCallId === "call-1"),
    ).toBe(true);
  });

  it("fails after repeated invalid model responses", async () => {
    let outputIndex = 0;
    const events: AgentLoopEvent[] = [];

    const result = await runAgentLoop({
      goal: "Inspect auth",
      projectContext: "Demo project",
      tools: [tool],
      signal: new AbortController().signal,
      callModel: async () => {
        outputIndex += 1;
        return "not an action";
      },
      executeTool: async () => ({ ok: false, content: "", error: "unused" }),
      onEvent: (event) => {
        events.push(event);
      },
    });

    expect(outputIndex).toBe(2);
    expect(result.status).toBe("failed");
    expect(events.filter((event) => event.kind === "error")).toHaveLength(2);
  });
});
