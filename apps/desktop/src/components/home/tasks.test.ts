import { describe, expect, it } from "vitest";
import { splitTasks } from "@/components/home/tasks";
import type { DurableAttentionSummary } from "@/types/durable-agent";
import type { ChatShell } from "@/types/project";

function makeChat(id: string, updatedAt = 1): ChatShell {
  return { id, projectId: "project-1", title: `Chat ${id}`, createdAt: 1, updatedAt };
}

function makeRow(overrides: Partial<DurableAttentionSummary> = {}): DurableAttentionSummary {
  return {
    chatId: "a",
    runId: "run-1",
    status: "awaiting_approval",
    pendingApprovals: 0,
    pendingExecutions: 0,
    unknownCount: 0,
    interrupted: false,
    updatedAt: 1,
    ...overrides,
  };
}

const reasonFor = (...rows: DurableAttentionSummary[]) =>
  splitTasks([makeChat("a")], rows).waiting[0]?.reason;

describe("splitTasks", () => {
  it("puts chats that need the user apart from recent ones, newest first", () => {
    const { waiting, recent } = splitTasks(
      [makeChat("old", 1), makeChat("a", 2), makeChat("new", 3)],
      [makeRow({ pendingApprovals: 1 })],
    );

    expect(waiting.map((task) => task.chat.id)).toEqual(["a"]);
    expect(recent.map((chat) => chat.id)).toEqual(["new", "old"]);
  });

  it("does not claim a chat is waiting while its run is still working", () => {
    const { waiting, recent } = splitTasks(
      [makeChat("a")],
      [makeRow({ status: "executing_model" })],
    );

    expect(waiting).toEqual([]);
    expect(recent).toHaveLength(1);
  });

  it("names the most urgent reason and adds up the runs of one chat", () => {
    expect(
      reasonFor(
        makeRow({ pendingApprovals: 1, unknownCount: 1 }),
        makeRow({ runId: "run-2", pendingApprovals: 2, pendingExecutions: 1 }),
      ),
    ).toBe("3 decisions needed");
    expect(reasonFor(makeRow({ status: "completed", unknownCount: 1 }))).toBe("1 outcome to check");
    expect(reasonFor(makeRow({ status: "awaiting_operation_results", pendingExecutions: 2 }))).toBe(
      "2 approved items not finished",
    );
    expect(reasonFor(makeRow({ status: "interrupted", interrupted: true }))).toBe(
      "Stopped before it finished",
    );
    expect(reasonFor(makeRow({ status: "awaiting_operation_results" }))).toBe("Ready to continue");
  });

  it("keeps every waiting chat but only the five latest recent ones", () => {
    const chats = Array.from({ length: 9 }, (_, index) => makeChat(`chat-${index}`, index));
    const rows = chats.slice(0, 2).map((chat) => makeRow({ chatId: chat.id, pendingApprovals: 1 }));
    const { waiting, recent } = splitTasks(chats, rows);

    expect(waiting).toHaveLength(2);
    expect(recent.map((chat) => chat.id)).toEqual([
      "chat-8",
      "chat-7",
      "chat-6",
      "chat-5",
      "chat-4",
    ]);
  });
});
