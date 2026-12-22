import { attentionNeedsDecision, countPhrase } from "@/components/durable/workflow-state";
import type { DurableAttentionSummary } from "@/types/durable-agent";
import type { ChatShell } from "@/types/project";

const MAX_RECENT = 5;

export interface WaitingTask {
  chat: ChatShell;
  reason: string;
}

function waitingReason(rows: DurableAttentionSummary[]): string {
  const total = (pick: (row: DurableAttentionSummary) => number) =>
    rows.reduce((sum, row) => sum + pick(row), 0);
  const approvals = total((row) => row.pendingApprovals);
  const executions = total((row) => row.pendingExecutions);
  const unknown = total((row) => row.unknownCount);

  if (approvals > 0) {
    return `${countPhrase(approvals, "decision")} needed`;
  }

  if (unknown > 0) {
    return `${countPhrase(unknown, "outcome")} to check`;
  }

  if (executions > 0) {
    return `${countPhrase(executions, "approved item")} not finished`;
  }

  if (rows.some((row) => row.interrupted || row.status === "interrupted")) {
    return "Stopped before it finished";
  }

  return "Ready to continue";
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
