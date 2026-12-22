import {
  FINISH_TOOL_NAME,
  PLAN_TOOL_NAME,
  trimMessages,
  runAgentLoop,
  type AgentLoopEvent,
  type AgentLoopOptions,
  type AgentModelMessage,
  type AgentModelResponse,
  type AgentToolDefinition,
  type AgentToolResult,
  type PrecommittedToolResult,
} from "@kloster/agent-core";
import { describe, expect, it, vi } from "vitest";

const readTool: AgentToolDefinition = {
  name: "read_file",
  description: "Read a project file.",
};

const createTool: AgentToolDefinition = {
  name: "create_file",
  description: "Stage a new file for approval.",
};

function toolCall(
  id: string,
  name: string,
  args: Record<string, unknown>,
): NonNullable<AgentModelResponse["toolCalls"]>[number] {
  return { id, name, arguments: args };
}

function planCall(id = "plan-1", steps = ["Inspect files", "Implement change"]) {
  return toolCall(id, PLAN_TOOL_NAME, { steps });
}

function finishCall(id = "finish-1", summary = "Done.") {
  return toolCall(id, FINISH_TOOL_NAME, { summary });
}

async function runLoop(
  callModel: AgentLoopOptions["callModel"],
  executeTool: AgentLoopOptions["executeTool"],
  overrides: Partial<AgentLoopOptions> = {},
) {
  const events: AgentLoopEvent[] = [];
  const result = await runAgentLoop({
    goal: "Complete the task",
    projectContext: "",
    tools: [readTool, createTool],
    callModel,
    executeTool,
    onEvent: (event) => {
      events.push(event);
    },
    signal: new AbortController().signal,
    nativeTools: true,
    ...overrides,
  });

  return { result, events };
}

describe("agent reliability — native finalization", () => {
  it("continues after a plain-text intermediate response and finishes with a native finish call", async () => {
    const responses: AgentModelResponse[] = [
      { text: "I will inspect the file first." },
      { text: "", toolCalls: [finishCall("finish-check", "Checker complete.")] },
    ];
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));
    let index = 0;

    const { result, events } = await runLoop(async () => responses[index++], executeTool);

    expect(result.status).toBe("completed");
    expect(result.summary).toBe("Checker complete.");
    expect(executeTool).not.toHaveBeenCalled();
    expect(events.map((event) => event.kind)).toEqual(["error", "finish"]);
    expect(events[0].title).toBe("Non-final model response");
    expect(events[0].detail).toContain("I will inspect the file first.");
  });

  it("accepts a valid native finish tool call as the final response", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));

    const { result, events } = await runLoop(
      async () => ({ text: "", toolCalls: [finishCall("finish-ok", "All done.")] }),
      executeTool,
    );

    expect(result.status).toBe("completed");
    expect(result.summary).toBe("All done.");
    expect(events.map((event) => event.kind)).toEqual(["finish"]);
  });

  it("accepts an explicit JSON finish action in native mode", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));

    const { result, events } = await runLoop(
      async () => JSON.stringify({ action: "finish", summary: "JSON finish." }),
      executeTool,
    );

    expect(result.status).toBe("completed");
    expect(result.summary).toBe("JSON finish.");
    expect(events.map((event) => event.kind)).toEqual(["finish"]);
  });

  it("fails after repeated empty native responses without calling tools", async () => {
    let calls = 0;
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));

    const { result, events } = await runLoop(async () => {
      calls += 1;
      return { text: "" };
    }, executeTool);

    expect(result.status).toBe("failed");
    expect(result.error).toMatch(/empty response/i);
    expect(calls).toBe(2);
    expect(executeTool).not.toHaveBeenCalled();
    expect(events.map((event) => event.title)).toEqual([
      "Empty model response",
      "Empty model response",
    ]);
  });

  it("does not treat a refusal as completion and preserves the refusal text", async () => {
    const refusal = "I cannot help with that request.";
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));

    const { result, events } = await runLoop(async () => ({ text: refusal }), executeTool);

    expect(result.status).toBe("failed");
    expect(result.error).toMatch(/non-final response/i);
    expect(executeTool).not.toHaveBeenCalled();
    expect(events).toHaveLength(2);
    expect(events.every((event) => event.detail?.includes(refusal))).toBe(true);
  });

  it("rejects repeated invalid finish calls without completing", async () => {
    let calls = 0;
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));

    const { result, events } = await runLoop(async () => {
      calls += 1;
      return { text: "", toolCalls: [toolCall(`finish-${calls}`, FINISH_TOOL_NAME, {})] };
    }, executeTool);

    expect(result.status).toBe("failed");
    expect(result.error).toMatch(/finish/i);
    expect(calls).toBe(2);
    expect(executeTool).not.toHaveBeenCalled();
    expect(events.map((event) => event.title)).toEqual(["Invalid finish", "Invalid finish"]);
  });

  it("does not execute unknown native tool names", async () => {
    let turn = 0;
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));

    const { result, events } = await runLoop(async () => {
      turn += 1;
      if (turn === 1) {
        return { text: "", toolCalls: [toolCall("c1", "write_file", { path: "a.ts" })] };
      }
      return { text: "", toolCalls: [finishCall("finish-unknown", "Handled unknown.")] };
    }, executeTool);

    expect(result.status).toBe("completed");
    expect(executeTool).not.toHaveBeenCalled();
    expect(events.some((event) => event.detail?.includes("unknown_tool"))).toBe(true);
  });

  it("preserves malformed JSON fallback output and fails after bounded retries", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));

    const { result, events } = await runLoop(async () => "not valid json", executeTool, {
      nativeTools: false,
    });

    expect(result.status).toBe("failed");
    expect(executeTool).not.toHaveBeenCalled();
    expect(events).toHaveLength(2);
    expect(events.every((event) => event.kind === "error")).toBe(true);
    expect(events.every((event) => event.detail?.includes("not valid json"))).toBe(true);
  });
});

describe("agent reliability — explicit planning", () => {
  it("requires a native plan before a mutating tool and records the plan step", async () => {
    let turn = 0;
    const executeTool = vi.fn(async () => ({ ok: true, content: "staged" }));

    const { result, events } = await runLoop(async () => {
      turn += 1;
      if (turn === 1) {
        return {
          text: "",
          toolCalls: [toolCall("c1", "create_file", { path: "a.ts", content: "x" })],
        };
      }
      if (turn === 2) return { text: "", toolCalls: [planCall()] };
      if (turn === 3) {
        return {
          text: "",
          toolCalls: [toolCall("c2", "create_file", { path: "a.ts", content: "x" })],
        };
      }
      return { text: "", toolCalls: [finishCall("finish-plan", "Planned and done.")] };
    }, executeTool);

    expect(result.status).toBe("completed");
    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(
      events.some((event) => event.kind === "tool" && event.detail?.includes("plan_required")),
    ).toBe(true);
    expect(
      events.some((event) => event.kind === "plan" && event.detail?.includes("Inspect files")),
    ).toBe(true);
  });

  it("executes a mutating tool after a native plan", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "staged" }));
    const calls = [
      planCall(),
      toolCall("c1", "create_file", { path: "a.ts", content: "x" }),
      finishCall("finish-2", "Created."),
    ];
    let index = 0;

    const { result, events } = await runLoop(
      async () => ({ text: "", toolCalls: [calls[index++]] }),
      executeTool,
    );

    expect(result.status).toBe("completed");
    expect(executeTool).toHaveBeenCalledWith(
      "create_file",
      { path: "a.ts", content: "x" },
      expect.any(AbortSignal),
    );
    expect(events.map((event) => event.kind)).toEqual(["plan", "tool", "finish"]);
    expect(events[0].detail).toContain("Inspect files");
  });

  it("fails after repeated missing-plan attempts", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "staged" }));

    const { result, events } = await runLoop(
      async () => ({
        text: "",
        toolCalls: [toolCall("c1", "create_file", { path: "a.ts", content: "x" })],
      }),
      executeTool,
    );

    expect(result.status).toBe("failed");
    expect(result.error).toMatch(/plan/i);
    expect(executeTool).not.toHaveBeenCalled();
    expect(events).toHaveLength(2);
  });

  it("requires and records a plan in JSON fallback mode", async () => {
    const outputs = [
      JSON.stringify({
        action: "tool",
        tool: "create_file",
        input: { path: "a.ts", content: "x" },
      }),
      JSON.stringify({ action: "plan", steps: ["Inspect", "Create"] }),
      JSON.stringify({
        action: "tool",
        tool: "create_file",
        input: { path: "a.ts", content: "x" },
      }),
      JSON.stringify({ action: "finish", summary: "Created." }),
    ];
    let index = 0;
    const executeTool = vi.fn(async () => ({ ok: true, content: "staged" }));

    const { result, events } = await runLoop(async () => outputs[index++], executeTool, {
      nativeTools: false,
    });

    expect(result.status).toBe("completed");
    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(events.map((event) => event.kind)).toEqual(["error", "plan", "tool", "finish"]);
  });
});

describe("agent reliability — cancellation and guards", () => {
  it("cancels before executing a tool if the signal aborts after the model response", async () => {
    const controller = new AbortController();
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));

    const { result } = await runLoop(
      async () => {
        controller.abort();
        return { text: "", toolCalls: [toolCall("c1", "read_file", { path: "a.ts" })] };
      },
      executeTool,
      { signal: controller.signal },
    );

    expect(result.status).toBe("cancelled");
    expect(executeTool).not.toHaveBeenCalled();
  });

  it("cancels during an asynchronous tool operation", async () => {
    const controller = new AbortController();
    let resolveTool!: (result: AgentToolResult) => void;
    const executeTool = vi.fn(() => {
      controller.abort();
      return new Promise<AgentToolResult>((resolve) => {
        resolveTool = resolve;
      });
    });

    const { result } = await runLoop(
      async () => ({ text: "", toolCalls: [toolCall("c1", "read_file", { path: "a.ts" })] }),
      executeTool,
      { signal: controller.signal },
    );
    resolveTool({ ok: true, content: "late result" });

    expect(result.status).toBe("cancelled");
    expect(executeTool).toHaveBeenCalledTimes(1);
  });

  it("cancels between multiple native tool calls", async () => {
    const controller = new AbortController();
    const executeTool = vi.fn(async (_name: string, input: Record<string, unknown>) => {
      if (input.path === "first.ts") controller.abort();
      return { ok: true, content: "ok" };
    });

    const { result } = await runLoop(
      async () => ({
        text: "",
        toolCalls: [
          toolCall("c1", "read_file", { path: "first.ts" }),
          toolCall("c2", "read_file", { path: "second.ts" }),
        ],
      }),
      executeTool,
      { signal: controller.signal },
    );

    expect(result.status).toBe("cancelled");
    expect(executeTool).toHaveBeenCalledTimes(1);
  });

  it("cleans up a pending staged item when abort arrives immediately after staging resolution", async () => {
    const controller = new AbortController();
    const cleanupPending = vi.fn();
    let turn = 0;
    const executeTool = vi.fn(async (): Promise<AgentToolResult> => ({
      ok: true,
      content: "staged",
      pending: { kind: "staged_change", id: "change-race" },
    }));

    const { result } = await runLoop(
      async () => {
        turn += 1;
        if (turn === 1) return { text: "", toolCalls: [planCall()] };
        return {
          text: "",
          toolCalls: [toolCall("c1", "create_file", { path: "a.ts", content: "x" })],
        };
      },
      executeTool,
      {
        signal: controller.signal,
        cleanupPending,
        onEvent: (event) => {
          if (event.kind === "tool" && event.title === "create_file") {
            controller.abort();
          }
        },
      },
    );

    expect(result.status).toBe("cancelled");
    expect(cleanupPending).toHaveBeenCalledTimes(1);
    expect(cleanupPending).toHaveBeenCalledWith({ kind: "staged_change", id: "change-race" });
  });

  it("does not clean up a pending item after handoff to the next model turn", async () => {
    const controller = new AbortController();
    const cleanupPending = vi.fn();
    let turn = 0;
    const executeTool = vi.fn(async (): Promise<AgentToolResult> => ({
      ok: true,
      content: "staged",
      pending: { kind: "staged_change", id: "change-handoff" },
    }));

    const { result } = await runLoop(
      async () => {
        turn += 1;
        if (turn === 1) return { text: "", toolCalls: [planCall()] };
        if (turn === 2) {
          return {
            text: "",
            toolCalls: [toolCall("c1", "create_file", { path: "a.ts", content: "x" })],
          };
        }

        controller.abort();
        return { text: "", toolCalls: [finishCall("finish-handoff", "Done.")] };
      },
      executeTool,
      { signal: controller.signal, cleanupPending },
    );

    expect(result.status).toBe("cancelled");
    expect(cleanupPending).not.toHaveBeenCalled();
  });

  it("cancels after a tool result without starting another model turn", async () => {
    const controller = new AbortController();
    const callModel = vi.fn(async () => ({
      text: "",
      toolCalls: [toolCall("c1", "read_file", { path: "a.ts" })],
    }));
    const executeTool = vi.fn(async () => {
      controller.abort();
      return { ok: true, content: "result" };
    });

    const { result } = await runLoop(callModel, executeTool, { signal: controller.signal });

    expect(result.status).toBe("cancelled");
    expect(callModel).toHaveBeenCalledTimes(1);
    expect(executeTool).toHaveBeenCalledTimes(1);
  });

  it("times out a slow tool and returns a structured error to the model", async () => {
    let turn = 0;
    const executeTool = vi.fn(() => new Promise<AgentToolResult>(() => {}));

    const { result, events } = await runLoop(
      async () => {
        turn += 1;
        return turn === 1
          ? { text: "", toolCalls: [toolCall("c1", "read_file", { path: "a.ts" })] }
          : { text: "", toolCalls: [finishCall("finish-timeout", "Handled timeout.")] };
      },
      executeTool,
      { toolTimeoutMs: 10 },
    );

    expect(result.status).toBe("completed");
    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(
      events.some((event) => event.kind === "tool" && event.detail?.includes("timed out")),
    ).toBe(true);
  });

  it("blocks duplicate identical tool calls", async () => {
    let turn = 0;
    const executeTool = vi.fn(async () => ({ ok: true, content: "file" }));

    const { result, events } = await runLoop(async () => {
      turn += 1;
      if (turn <= 2) {
        return { text: "", toolCalls: [toolCall(`c${turn}`, "read_file", { path: "a.ts" })] };
      }
      return { text: "", toolCalls: [finishCall("finish-dup", "Done.")] };
    }, executeTool);

    expect(result.status).toBe("completed");
    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(events.some((event) => event.detail?.includes("Duplicate tool call"))).toBe(true);
  });

  it("enforces the overall tool-call budget", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "file" }));

    const { result } = await runLoop(
      async () => ({
        text: "",
        toolCalls: [
          toolCall("c1", "read_file", { path: "a.ts" }),
          toolCall("c2", "read_file", { path: "b.ts" }),
        ],
      }),
      executeTool,
      { maxToolCalls: 1 },
    );

    expect(result.status).toBe("failed");
    expect(result.error).toMatch(/budget/i);
    expect(result.errorCode).toBe("tool_budget_exhausted");
    expect(executeTool).toHaveBeenCalledTimes(1);
  });

  it("counts unknown native tools toward the tool-call budget", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "file" }));

    const { result } = await runLoop(
      async () => ({
        text: "",
        toolCalls: [
          toolCall("c1", "write_file", { path: "a.ts" }),
          toolCall("c2", "read_file", { path: "b.ts" }),
        ],
      }),
      executeTool,
      { maxToolCalls: 1 },
    );

    expect(result.status).toBe("failed");
    expect(result.errorCode).toBe("tool_budget_exhausted");
    expect(executeTool).not.toHaveBeenCalled();
  });

  it("counts plan-blocked mutation attempts toward the tool-call budget", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "staged" }));

    const { result } = await runLoop(
      async () => ({
        text: "",
        toolCalls: [
          toolCall("c1", "create_file", { path: "a.ts", content: "x" }),
          toolCall("c2", "read_file", { path: "b.ts" }),
        ],
      }),
      executeTool,
      { maxToolCalls: 1 },
    );

    expect(result.status).toBe("failed");
    expect(result.errorCode).toBe("tool_budget_exhausted");
    expect(executeTool).not.toHaveBeenCalled();
  });

  it("counts invalid JSON tool arguments toward the tool-call budget", async () => {
    const outputs = [
      JSON.stringify({ action: "tool", tool: "read_file", input: "not-an-object" }),
      JSON.stringify({ action: "tool", tool: "read_file", input: { path: "a.ts" } }),
    ];
    let index = 0;
    const executeTool = vi.fn(async () => ({ ok: true, content: "file" }));

    const { result } = await runLoop(async () => outputs[index++], executeTool, {
      maxToolCalls: 1,
      nativeTools: false,
    });

    expect(result.status).toBe("failed");
    expect(result.errorCode).toBe("tool_budget_exhausted");
    expect(executeTool).not.toHaveBeenCalled();
  });

  it("counts duplicate attempts toward the tool-call budget", async () => {
    let turn = 0;
    const executeTool = vi.fn(async () => ({ ok: true, content: "file" }));

    const { result } = await runLoop(
      async () => {
        turn += 1;
        if (turn <= 2) {
          return { text: "", toolCalls: [toolCall(`c${turn}`, "read_file", { path: "a.ts" })] };
        }
        return { text: "", toolCalls: [finishCall("finish-budget", "Done.")] };
      },
      executeTool,
      { maxToolCalls: 2 },
    );

    expect(result.status).toBe("failed");
    expect(result.errorCode).toBe("tool_budget_exhausted");
    expect(executeTool).toHaveBeenCalledTimes(1);
  });

  it("prevents multiple calls in one response from bypassing the budget", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "file" }));

    const { result } = await runLoop(
      async () => ({
        text: "",
        toolCalls: [
          toolCall("c1", "read_file", { path: "a.ts" }),
          toolCall("c2", "read_file", { path: "b.ts" }),
          toolCall("c3", "read_file", { path: "c.ts" }),
        ],
      }),
      executeTool,
      { maxToolCalls: 2 },
    );

    expect(result.status).toBe("failed");
    expect(result.errorCode).toBe("tool_budget_exhausted");
    expect(executeTool).toHaveBeenCalledTimes(2);
  });

  it.each([
    {
      name: "native",
      nativeTools: true,
      response: (turn: number) =>
        turn === 1
          ? { text: "", toolCalls: [planCall()] }
          : { text: "", toolCalls: [toolCall("c1", "read_file", { path: "a.ts" })] },
    },
    {
      name: "JSON fallback",
      nativeTools: false,
      response: (turn: number) =>
        turn === 1
          ? JSON.stringify({ action: "plan", steps: ["Inspect"] })
          : JSON.stringify({ action: "tool", tool: "read_file", input: { path: "a.ts" } }),
    },
  ])("counts plan control actions consistently in $name mode", async (variant) => {
    let turn = 0;
    const executeTool = vi.fn(async () => ({ ok: true, content: "file" }));

    const { result } = await runLoop(
      async () => {
        turn += 1;
        return variant.response(turn);
      },
      executeTool,
      { maxToolCalls: 1, nativeTools: variant.nativeTools },
    );

    expect(result.status).toBe("failed");
    expect(result.errorCode).toBe("tool_budget_exhausted");
    expect(executeTool).not.toHaveBeenCalled();
  });
});

describe("agent reliability — atomic history trimming", () => {
  const goal: AgentModelMessage = { role: "user", content: "goal" };

  function toolGroup(id: string, result: string): AgentModelMessage[] {
    return [
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id, name: "read_file", arguments: { path: `${id}.ts` } }],
      },
      {
        role: "tool",
        content: result,
        toolCallId: id,
        toolName: "read_file",
      },
    ];
  }

  it("removes an oldest complete tool group without orphaning its tool result", () => {
    const trimmed = trimMessages(
      [goal, ...toolGroup("c1", "old-result"), ...toolGroup("c2", "new-result")],
      20,
    );

    expect(trimmed.ok).toBe(true);
    if (!trimmed.ok) return;
    expect(trimmed.messages.map((message) => message.role)).toEqual(["user", "assistant", "tool"]);
    expect(trimmed.messages[2].toolCallId).toBe("c2");
    expect(trimmed.messages.some((message) => message.toolCallId === "c1")).toBe(false);
  });

  it("keeps multiple tool calls and multiple results in one atomic group when they fit", () => {
    const messages: AgentModelMessage[] = [
      goal,
      {
        role: "assistant",
        content: "",
        toolCalls: [
          { id: "c1", name: "read_file", arguments: { path: "a.ts" } },
          { id: "c2", name: "read_file", arguments: { path: "b.ts" } },
        ],
      },
      { role: "tool", content: "a", toolCallId: "c1", toolName: "read_file" },
      { role: "tool", content: "b", toolCallId: "c2", toolName: "read_file" },
    ];

    const trimmed = trimMessages(messages, 100);

    expect(trimmed.ok).toBe(true);
    if (!trimmed.ok) return;
    expect(trimmed.messages).toHaveLength(4);
    expect(trimmed.messages.map((message) => message.role)).toEqual([
      "user",
      "assistant",
      "tool",
      "tool",
    ]);
    expect(trimmed.messages.map((message) => message.toolCallId)).toEqual([
      undefined,
      undefined,
      "c1",
      "c2",
    ]);
  });

  it("drops the entire multiple-call group when it no longer fits", () => {
    const messages: AgentModelMessage[] = [
      goal,
      {
        role: "assistant",
        content: "",
        toolCalls: [
          { id: "c1", name: "read_file", arguments: {} },
          { id: "c2", name: "read_file", arguments: {} },
        ],
      },
      { role: "tool", content: "a", toolCallId: "c1", toolName: "read_file" },
      { role: "tool", content: "b", toolCallId: "c2", toolName: "read_file" },
    ];

    const trimmed = trimMessages(messages, 5);

    expect(trimmed.ok).toBe(true);
    if (!trimmed.ok) return;
    expect(trimmed.messages).toEqual([goal]);
  });

  it("removes groups before and after the retained window deterministically", () => {
    const messages = [
      goal,
      ...toolGroup("c1", "1111"),
      ...toolGroup("c2", "2222"),
      ...toolGroup("c3", "3333"),
    ];
    const trimmed = trimMessages(messages, 12);

    expect(trimmed.ok).toBe(true);
    if (!trimmed.ok) return;
    expect(trimmed.messages.map((message) => message.toolCallId)).toEqual([
      undefined,
      undefined,
      "c2",
      undefined,
      "c3",
    ]);
    expect(
      trimmed.messages.reduce((total, message) => total + message.content.length, 0),
    ).toBeLessThanOrEqual(12);
  });

  it("rejects a tool result with a mismatched tool-call id", () => {
    const mismatched = trimMessages(
      [
        goal,
        {
          role: "assistant",
          content: "",
          toolCalls: [{ id: "c1", name: "read_file", arguments: {} }],
        },
        { role: "tool", content: "wrong", toolCallId: "c2", toolName: "read_file" },
      ],
      100,
    );

    expect(mismatched.ok).toBe(false);
    if (!mismatched.ok) expect(mismatched.error).toMatch(/tool-call id|match/i);
  });

  it("returns deterministic errors for an impossible budget or malformed history", () => {
    const tooSmall = trimMessages([goal], 2);
    expect(tooSmall.ok).toBe(false);
    if (!tooSmall.ok) expect(tooSmall.error).toMatch(/cannot fit safely/i);

    const orphan = trimMessages([goal, { role: "tool", content: "result", toolCallId: "c1" }], 100);
    expect(orphan.ok).toBe(false);

    const missingResult = trimMessages(
      [
        goal,
        {
          role: "assistant",
          content: "",
          toolCalls: [{ id: "c1", name: "read_file", arguments: {} }],
        },
      ],
      100,
    );
    expect(missingResult.ok).toBe(false);
  });
});

describe("agent reliability — response-scoped precommitted durable results", () => {
  const failClosed: AgentToolResult = {
    ok: false,
    content: "",
    error: "Durable mutating operations are not available in Phase 0.2.2.1.",
    errorCode: "durable_operations_not_implemented",
  };

  const nativePrecommit = (
    responseId: string,
    toolCallId: string,
    toolName = "create_file",
  ): PrecommittedToolResult => ({
    kind: "native",
    responseId,
    toolCallId,
    toolName,
    result: failClosed,
  });

  it("consumes a native precommitted result before plan-required or executeTool", async () => {
    const seenMessages: AgentModelMessage[][] = [];
    const responses: AgentModelResponse[] = [
      {
        text: "Trying a mutation.",
        responseId: "native-1",
        toolCalls: [toolCall("mut-1", "create_file", { path: "a.ts", content: "x" })],
      },
      {
        text: "",
        responseId: "native-2",
        toolCalls: [finishCall("finish-1", "Handled fail-closed result.")],
      },
    ];
    let index = 0;
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));

    const { result, events } = await runLoop(
      async (messages) => {
        seenMessages.push(structuredClone(messages));
        return responses[index++];
      },
      executeTool,
      {
        requirePlan: true,
        precommittedResults: [nativePrecommit("native-1", "mut-1")],
      },
    );

    expect(result.status).toBe("completed");
    expect(result.summary).toBe("Handled fail-closed result.");
    expect(executeTool).not.toHaveBeenCalled();
    expect(events.some((event) => event.detail?.includes("plan_required"))).toBe(false);
    const toolMessage = seenMessages[1].find(
      (message) => message.role === "tool" && message.toolCallId === "mut-1",
    );
    expect(toolMessage?.content).toBe(
      "Error: [durable_operations_not_implemented] Durable mutating operations are not available in Phase 0.2.2.1.",
    );
  });

  it("keeps tool-budget ordering while consuming precommitted results", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));
    const result = await runAgentLoop({
      goal: "Budget test",
      projectContext: "",
      tools: [readTool, createTool],
      callModel: async () => ({
        text: "",
        responseId: "budget-1",
        toolCalls: [
          toolCall("mut-1", "create_file", { path: "a.ts", content: "x" }),
          toolCall("mut-2", "edit_file", { path: "a.ts", content: "y" }),
        ],
      }),
      executeTool,
      onEvent: () => undefined,
      signal: new AbortController().signal,
      nativeTools: true,
      maxToolCalls: 1,
      precommittedResults: [
        nativePrecommit("budget-1", "mut-1"),
        nativePrecommit("budget-1", "mut-2", "edit_file"),
      ],
    });

    expect(result.status).toBe("failed");
    expect(result.errorCode).toBe("tool_budget_exhausted");
    expect(executeTool).not.toHaveBeenCalled();
  });

  it("consumes one JSON fallback precommitted result matched by response, tool, and input", async () => {
    const seenMessages: AgentModelMessage[][] = [];
    const executeTool = vi.fn(async () => ({ ok: true, content: "unused" }));
    const responses: AgentModelResponse[] = [
      {
        responseId: "json-1",
        text: JSON.stringify({
          action: "tool",
          tool: "create_file",
          input: { path: "a.ts", content: "x" },
        }),
      },
      {
        responseId: "json-2",
        text: JSON.stringify({ action: "finish", summary: "JSON fail-closed handled." }),
      },
    ];
    let index = 0;
    const { result, events } = await runLoop(
      async (messages) => {
        seenMessages.push(structuredClone(messages));
        return responses[index++];
      },
      executeTool,
      {
        requirePlan: true,
        precommittedResults: [
          {
            kind: "json",
            responseId: "json-1",
            toolName: "create_file",
            toolInput: { path: "a.ts", content: "x" },
            result: failClosed,
          },
        ],
      },
    );

    expect(result.status).toBe("completed");
    expect(executeTool).not.toHaveBeenCalled();
    expect(events.some((event) => event.detail?.includes("plan_required"))).toBe(false);
    const synthetic = seenMessages[1].find(
      (message) =>
        message.role === "user" && message.content.startsWith("Tool create_file failed:"),
    );
    expect(synthetic?.content).toBe(
      "Tool create_file failed: [durable_operations_not_implemented] Durable mutating operations are not available in Phase 0.2.2.1.",
    );
  });

  it("cannot reuse a native precommitted result for a later response even with the same tool-call id", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "fresh tool result" }));
    const responses: AgentModelResponse[] = [
      {
        responseId: "turn-1",
        text: "",
        toolCalls: [toolCall("shared-id", "read_file", { path: "a.ts" })],
      },
      {
        responseId: "turn-2",
        text: "",
        toolCalls: [toolCall("shared-id", "read_file", { path: "b.ts" })],
      },
      {
        responseId: "turn-3",
        text: "",
        toolCalls: [finishCall("finish-1", "Done.")],
      },
    ];
    let index = 0;

    const { result } = await runLoop(async () => responses[index++], executeTool, {
      requirePlan: false,
      precommittedResults: [
        {
          kind: "native",
          responseId: "turn-1",
          toolCallId: "shared-id",
          toolName: "read_file",
          result: { ok: true, content: "old precommitted result" },
        },
      ],
    });

    expect(result.status).toBe("completed");
    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(executeTool).toHaveBeenCalledWith(
      "read_file",
      { path: "b.ts" },
      expect.any(AbortSignal),
    );
  });

  it("does not let a precommitted result be consumed twice or revive in a later response", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "fresh tool result" }));
    const responses: AgentModelResponse[] = [
      {
        responseId: "turn-1",
        text: "",
        toolCalls: [toolCall("call-1", "read_file", { path: "a.ts" })],
      },
      {
        responseId: "turn-1",
        text: "",
        toolCalls: [toolCall("call-1", "read_file", { path: "a.ts" })],
      },
      {
        responseId: "turn-2",
        text: "",
        toolCalls: [finishCall("finish-1", "Done.")],
      },
    ];
    let index = 0;

    const { result } = await runLoop(async () => responses[index++], executeTool, {
      requirePlan: false,
      precommittedResults: [
        {
          kind: "native",
          responseId: "turn-1",
          toolCallId: "call-1",
          toolName: "read_file",
          result: { ok: true, content: "precommitted once" },
        },
      ],
    });

    expect(result.status).toBe("completed");
    expect(executeTool).toHaveBeenCalledTimes(1);
  });

  it("discards an unmatched precommitted result at the end of its response scope", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "executed" }));
    const responses: AgentModelResponse[] = [
      {
        responseId: "turn-1",
        text: "",
        toolCalls: [toolCall("call-other", "read_file", { path: "other.ts" })],
      },
      {
        responseId: "turn-1",
        text: "",
        toolCalls: [toolCall("call-miss", "read_file", { path: "a.ts" })],
      },
      {
        responseId: "turn-2",
        text: "",
        toolCalls: [finishCall("finish-1", "Done.")],
      },
    ];
    let index = 0;

    const { result } = await runLoop(async () => responses[index++], executeTool, {
      requirePlan: false,
      precommittedResults: [
        {
          kind: "native",
          responseId: "turn-1",
          toolCallId: "call-miss",
          toolName: "read_file",
          result: { ok: true, content: "should be discarded" },
        },
      ],
    });

    expect(result.status).toBe("completed");
    expect(executeTool).toHaveBeenCalledTimes(2);
  });

  it("requires response and input match for JSON fallback precommitted results", async () => {
    const executeTool = vi.fn(async () => ({ ok: true, content: "executed" }));
    const responses: AgentModelResponse[] = [
      {
        responseId: "json-1",
        text: JSON.stringify({
          action: "tool",
          tool: "read_file",
          input: { path: "other.ts" },
        }),
      },
      {
        responseId: "json-2",
        text: JSON.stringify({
          action: "tool",
          tool: "read_file",
          input: { path: "expected.ts" },
        }),
      },
      {
        responseId: "json-3",
        text: JSON.stringify({ action: "finish", summary: "Done." }),
      },
    ];
    let index = 0;

    const { result } = await runLoop(async () => responses[index++], executeTool, {
      requirePlan: false,
      precommittedResults: [
        {
          kind: "json",
          responseId: "json-1",
          toolName: "read_file",
          toolInput: { path: "expected.ts" },
          result: { ok: true, content: "should not match" },
        },
      ],
    });

    expect(result.status).toBe("completed");
    expect(executeTool).toHaveBeenCalledTimes(2);
  });
});
