import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  compactDurableMessages,
  CONTEXT_LIMITS,
  measureContextEnvelope,
  parseProjectContextSnapshot,
  renderProjectContextSnapshot,
  validateContextEnvelope,
  validateContextSnapshotRaw,
  type ContextBudgetMessage,
} from "@kloster/agent-core";

const fingerprint = `v2:${"a".repeat(64)}`;

const validSnapshot = {
  schemaVersion: 1,
  capturedAt: 1_700_000_000_000,
  capturedBy: "native",
  workspaceFingerprint: fingerprint,
  projectName: "Contract Fixture",
  topLevelEntries: ["README.md", "src/"],
  manifests: {
    readme: true,
    git: false,
    packageJson: false,
    cargoToml: false,
    pyproject: false,
  },
  truncated: false,
  refreshReason: "initial",
};

function goldenInput() {
  return {
    systemInstructions: " \n  You are helpful. 😀\t ",
    tools: [
      {
        name: "read_file",
        description: 'Read "quoted" / café 😀\nline',
        parameters: {
          type: "object",
          properties: { path: { type: "string" } },
          required: ["path"],
        },
      },
      {
        name: "write_file",
        description: "Write file",
        parameters: {
          type: "object",
          properties: { path: { type: "string" }, content: { type: "string" } },
          required: ["path", "content"],
        },
      },
    ],
    messages: [
      {
        role: "user",
        content: 'Hello "world"\n\t\u0001😀 / café',
      },
      {
        role: "assistant",
        content: "Calling tools",
        toolCalls: [
          {
            id: "call_1",
            name: "read_file",
            arguments: {
              path: "src/main.ts",
              options: { encoding: "utf-8", lines: 120 },
            },
          },
          {
            id: "call_2",
            name: "write_file",
            arguments: {
              path: "out.txt",
              content: "line1\nline2",
              nested: [1, true, null, "é"],
            },
          },
        ],
      },
      {
        role: "tool",
        content: "ok 😀",
        toolCallId: "call_1",
        toolName: "read_file",
      },
    ],
  };
}

describe("shared context contracts", () => {
  it("matches native golden canonical JSON and envelope totals", () => {
    expect(
      canonicalJson({
        b: 1,
        a: { z: 2, y: 3 },
        c: [3, 1, 2],
        d: null,
        e: true,
        f: false,
      }),
    ).toBe('{"a":{"y":3,"z":2},"b":1,"c":[3,1,2],"d":null,"e":true,"f":false}');

    const report = measureContextEnvelope(goldenInput());
    expect(report).toEqual({
      unit: "char",
      totalChars: 786,
      systemChars: 18,
      toolsChars: 338,
      messagesChars: 430,
      toolCallArgsChars: 135,
      messageCount: 3,
      limitChars: CONTEXT_LIMITS.maxEnvelopeChars,
      withinBudget: true,
    });
    expect(validateContextEnvelope(goldenInput())).toEqual(report);
    expect(report.toolCallArgsChars).toBeLessThan(report.messagesChars);
  });

  it("counts Unicode scalars and 1 MiB tool arguments without double counting", () => {
    const report = measureContextEnvelope({
      systemInstructions: null,
      tools: [],
      messages: [
        { role: "user", content: "call" },
        {
          role: "assistant",
          content: "call",
          toolCalls: [
            { id: "call_1", name: "t", arguments: "a".repeat(1024 * 1024) },
          ],
        },
      ],
    });
    expect(report.toolCallArgsChars).toBe(1_048_578);
    expect(report.messagesChars).toBe(1_048_701);
    expect(report.totalChars).toBe(1_048_703);
    expect(report.withinBudget).toBe(false);
  });

  it("drops the oldest messages when there are more than one request may carry", () => {
    const messages: ContextBudgetMessage[] = Array.from(
      { length: CONTEXT_LIMITS.maxMessages + 5 },
      (_, index) => ({ role: index % 2 === 0 ? "user" : "assistant", content: `m${index}` }),
    );
    const result = compactDurableMessages({
      messages,
      maxContextChars: CONTEXT_LIMITS.maxDurableChars,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.droppedMessages).toBe(5);
    expect(result.messages[0].content).toBe("m0");
    expect(result.messages.at(-1)?.content).toBe(messages.at(-1)?.content);
  });

  it("compacts oldest complete groups while preserving goal and latest tool batch", () => {
    const messages: ContextBudgetMessage[] = [
      { role: "user", content: "GOAL " + "g".repeat(200) },
      { role: "assistant", content: "old answer " + "o".repeat(300) },
      { role: "user", content: "middle request " + "m".repeat(300) },
      { role: "assistant", content: "old tools", toolCalls: [
        { id: "old-1", name: "read_file", arguments: { path: "old.ts" } },
        { id: "old-2", name: "read_file", arguments: { path: "old2.ts" } },
      ]},
      { role: "tool", toolCallId: "old-1", toolName: "read_file", content: "old result 1" },
      { role: "tool", toolCallId: "old-2", toolName: "read_file", content: "old result 2" },
      { role: "assistant", content: "latest", toolCalls: [
        { id: "new-1", name: "read_file", arguments: { path: "new.ts" } },
        { id: "new-2", name: "read_file", arguments: { path: "new2.ts" } },
      ]},
      { role: "tool", toolCallId: "new-1", toolName: "read_file", content: "new result 1" },
      { role: "tool", toolCallId: "new-2", toolName: "read_file", content: "new result 2" },
    ];
    const input = {
      messages,
      systemInstructions: "System. Recorded plan (informational): 1. Keep goal.",
      tools: [{ name: "read_file", description: "Read", parameters: { type: "object" } }],
      maxContextChars: 900,
    };
    const first = compactDurableMessages(input);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.droppedMessages).toBeGreaterThan(0);
    expect(first.messages[0].content).toContain("GOAL");
    expect(first.messages.some((message) => message.toolCallId === "old-1")).toBe(false);
    const toolCalls = first.messages
      .filter((message) => message.role === "tool")
      .map((message) => message.toolCallId);
    expect(toolCalls).toEqual(["new-1", "new-2"]);
    expect(first.report.totalChars).toBeLessThanOrEqual(900);
    expect(first.report.withinBudget).toBe(true);
    const second = compactDurableMessages(input);
    expect(second).toEqual(first);
  });

  it("preserves a newer non-tool turn instead of pinning an older tool batch", () => {
    const messages: ContextBudgetMessage[] = [
      { role: "user", content: "GOAL" },
      {
        role: "assistant",
        content: "old",
        toolCalls: [{ id: "a", name: "read", arguments: {} }],
      },
      { role: "tool", toolCallId: "a", toolName: "read", content: "old-result" },
      { role: "assistant", content: "LATEST-ASSISTANT" },
    ];
    const result = compactDurableMessages({
      messages,
      systemInstructions: "sys",
      tools: [],
      maxContextChars: 150,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.droppedMessages).toBeGreaterThan(0);
    expect(result.messages[0].content).toBe("GOAL");
    expect(result.messages.at(-1)?.content).toBe("LATEST-ASSISTANT");
    expect(result.messages.some((message) => message.toolCallId === "a")).toBe(false);
  });

  it("preserves the newest JSON-fallback assistant/result pair after an older native batch", () => {
    const messages: ContextBudgetMessage[] = [
      { role: "user", content: "GOAL" },
      {
        role: "assistant",
        content: "old native",
        toolCalls: [{ id: "a", name: "read", arguments: { path: "old" } }],
      },
      { role: "tool", toolCallId: "a", toolName: "read", content: "old-result" },
      { role: "assistant", content: "RAW-JSON-ACTION" },
      { role: "user", content: "Tool read_file result: LATEST-JSON-FALLBACK-RESULT" },
    ];
    const result = compactDurableMessages({
      messages,
      systemInstructions: "sys",
      tools: [],
      maxContextChars: 260,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.messages[0].content).toBe("GOAL");
    expect(result.messages.some((message) => message.content === "RAW-JSON-ACTION")).toBe(true);
    expect(
      result.messages.some((message) => message.content.includes("LATEST-JSON-FALLBACK-RESULT")),
    ).toBe(true);
    expect(result.messages.some((message) => message.toolCallId === "a")).toBe(false);
    expect(result.messages.at(-2)?.content).toBe("RAW-JSON-ACTION");
  });

  it("fails closed when a huge latest tool result plus mandatory state exceeds the budget", () => {
    const result = compactDurableMessages({
      messages: [
        { role: "user", content: "GOAL" },
        { role: "assistant", content: "old" },
        {
          role: "assistant",
          content: "latest",
          toolCalls: [{ id: "new", name: "read_file", arguments: { path: "big" } }],
        },
        { role: "tool", toolCallId: "new", toolName: "read_file", content: "R".repeat(5000) },
      ],
      systemInstructions: "system",
      tools: [],
      maxContextChars: 500,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errorCode).toBe("context_budget_exceeded");
  });

  it("fails closed when pinned goal and system exceed the durable budget", () => {
    const result = compactDurableMessages({
      messages: [{ role: "user", content: "G".repeat(500) }],
      systemInstructions: "S".repeat(500),
      tools: [],
      maxContextChars: 100,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errorCode).toBe("context_budget_exceeded");
    expect(result.droppedMessages).toBe(0);
  });

  it("rejects incomplete tool batches without orphaning messages", () => {
    const result = compactDurableMessages({
      messages: [
        { role: "user", content: "GOAL" },
        {
          role: "assistant",
          content: "batch",
          toolCalls: [
            { id: "a", name: "read_file", arguments: {} },
            { id: "b", name: "read_file", arguments: {} },
          ],
        },
        { role: "tool", toolCallId: "a", toolName: "read_file", content: "only one" },
      ],
      systemInstructions: "system",
      tools: [],
      maxContextChars: 10_000,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errorCode).toBe("context_budget_exceeded");
  });

  it("validates and renders snapshot V1 without exposing an absolute workspace path", () => {
    const parsed = parseProjectContextSnapshot(JSON.stringify(validSnapshot));
    expect(parsed).toEqual(validSnapshot);
    expect(validateContextSnapshotRaw(JSON.stringify(validSnapshot)).kind).toBe("v1");
    const rendered = renderProjectContextSnapshot(JSON.stringify(validSnapshot));
    expect(rendered).toContain("Workspace metadata");
    expect(rendered).toContain("Project: Contract Fixture");
    expect(rendered).toContain("Workspace fingerprint: " + fingerprint);
    expect(rendered).not.toContain("rootPath");
    expect(rendered).not.toContain("C:\\");
    expect(validateContextSnapshotRaw("Legacy plain text")).toEqual({
      kind: "legacy",
      text: "Legacy plain text",
    });
    expect(() => parseProjectContextSnapshot("{bad json")).toThrow();
    expect(() =>
      parseProjectContextSnapshot(
        JSON.stringify({ ...validSnapshot, capturedBy: "renderer" }),
      ),
    ).toThrow();
    expect(() =>
      parseProjectContextSnapshot(
        JSON.stringify({ ...validSnapshot, topLevelEntries: ["../secret"] }),
      ),
    ).toThrow();
    expect(() =>
      parseProjectContextSnapshot(
        JSON.stringify({ ...validSnapshot, workspaceFingerprint: "v1:abc" }),
      ),
    ).toThrow();
  });
});
