import { attentionNeedsDecision } from "@/components/durable/workflow-state";
import type { DurableAttentionSummary } from "@/types/durable-agent";
import type { ChatShell } from "@/types/project";

const MAX_RECENT = 5;

export interface WaitingReason {
  kind: "decisions" | "outcomes" | "unfinished" | "interrupted" | "ready";
  count: number;
}

export interface WaitingTask {
  chat: ChatShell;
  reason: WaitingReason;
}

function waitingReason(rows: DurableAttentionSummary[]): WaitingReason {
  const total = (pick: (row: DurableAttentionSummary) => number) =>
    rows.reduce((sum, row) => sum + pick(row), 0);
  const approvals = total((row) => row.pendingApprovals);
  const executions = total((row) => row.pendingExecutions);
  const unknown = total((row) => row.unknownCount);

  if (approvals > 0) {
    return { kind: "decisions", count: approvals };
  }

  if (unknown > 0) {
    return { kind: "outcomes", count: unknown };
  }

  if (executions > 0) {
    return { kind: "unfinished", count: executions };
  }

  if (rows.some((row) => row.interrupted || row.status === "interrupted")) {
    return { kind: "interrupted", count: 0 };
  }

  return { kind: "ready", count: 0 };
}

export function splitTasks(
  chats: ChatShell[],
  attention: DurableAttentionSummary[],
): { waiting: WaitingTask[]; recent: ChatShell[] } {
  const waiting: WaitingTask[] = [];
  const recent: ChatShell[] = [];

  for (const chat of [...chats].sort((left, right) => right.updatedAt - left.updatedAt)) {
    const rows = attention.filter((row) => row.chatId === chat.id && attentionNeedsDecision(row));

    if (rows.length > 0) {
      waiting.push({ chat, reason: waitingReason(rows) });
    } else if (recent.length < MAX_RECENT) {
      recent.push(chat);
    }
  }

  return { waiting, recent };
}
