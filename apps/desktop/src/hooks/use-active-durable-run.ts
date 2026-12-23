import { useCallback, useMemo } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  attentionNeedsDecision,
  isBlockingDurableRunStatus,
  mergeDurableRunSummary,
} from "@/components/durable/workflow-state";
import { useDurableAttention } from "@/hooks/use-durable-attention";
import { useDurableRunTimeline } from "@/hooks/use-durable-run-timeline";
import {
  durableWorkflowKeys,
  invalidateDurableWorkflow,
  useDurableRuns,
} from "@/hooks/use-durable-workflow";
import type {
  DurableAgentRun,
  DurableAttentionSummary,
  DurableRunTimeline,
} from "@/types/durable-agent";

export { readChatRunActiveError } from "@/services/durable-agent";
export type { ChatRunActiveError } from "@/services/durable-agent";

export async function mergeDurableRunIntoCache(
  queryClient: QueryClient,
  run: DurableAgentRun,
): Promise<void> {
  queryClient.setQueryData<DurableAgentRun[]>(
    durableWorkflowKeys.runs(run.chatId),
    (current) => mergeDurableRunSummary(current ?? [], run),
  );

  await Promise.all([
    queryClient.invalidateQueries({ queryKey: durableWorkflowKeys.timeline(run.id) }),
    queryClient.invalidateQueries({ queryKey: durableWorkflowKeys.attention(run.projectId) }),
    queryClient.invalidateQueries({ queryKey: durableWorkflowKeys.runs(run.chatId) }),
  ]);
}

export interface ActiveDurableRunState {
  activeRun: DurableAgentRun | null;
  latestRun: DurableAgentRun | null;
  timeline: DurableRunTimeline | null;
  attention: DurableAttentionSummary[];
  blocking: boolean;
  pendingApprovals: number;
  pendingExecutions: number;
  unknownCount: number;
  interrupted: boolean;
  isLoading: boolean;
  refresh: () => Promise<void>;
}

export function useActiveDurableRun(
  chatId: string | null | undefined,
  projectId: string | null | undefined,
): ActiveDurableRunState {
  const queryClient = useQueryClient();
  const normalizedChatId = chatId ?? null;
  const normalizedProjectId = projectId ?? null;
  const attentionQuery = useDurableAttention(normalizedProjectId);
  const attention = useMemo(() => attentionQuery.data ?? [], [attentionQuery.data]);
  const chatAttention = useMemo(
    () =>
      normalizedChatId
        ? attention.filter((summary) => summary.chatId === normalizedChatId)
        : [],
    [attention, normalizedChatId],
  );
  // A finished run that no check confirms is listed too, but it keeps nobody from going on.
  const unresolved = useMemo(() => chatAttention.filter(attentionNeedsDecision), [chatAttention]);
  const runsQuery = useDurableRuns(normalizedChatId, unresolved.length > 0);
  const runs = runsQuery.data;

  const sortedRuns = useMemo(
    () =>
      runs
        ? [...runs].sort((left, right) => {
            if (right.createdAt !== left.createdAt) {
              return right.createdAt - left.createdAt;
            }
            return right.updatedAt - left.updatedAt;
          })
        : [],
    [runs],
  );
  const latestRun = sortedRuns[0] ?? null;

  const activeRun = useMemo(() => {
    if (sortedRuns.length === 0) {
      return null;
    }

    const attentionRunIds = new Set(unresolved.map((summary) => summary.runId));
    return (
      sortedRuns.find(
        (run) => isBlockingDurableRunStatus(run.status) || attentionRunIds.has(run.id),
      ) ?? null
    );
  }, [sortedRuns, unresolved]);

  const timelineRunId = activeRun?.id ?? latestRun?.id ?? null;
  const timelineQuery = useDurableRunTimeline(timelineRunId);
  const timeline = useMemo(() => {
    const data = timelineQuery.data;
    return data && timelineRunId && data.run.id === timelineRunId ? data : null;
  }, [timelineRunId, timelineQuery.data]);

  const matchingAttention = activeRun
    ? (chatAttention.find((summary) => summary.runId === activeRun.id) ?? null)
    : null;
  const pendingSource = matchingAttention ?? timeline?.pending ?? null;
  const pendingApprovals = pendingSource?.pendingApprovals ?? 0;
  const pendingExecutions = pendingSource?.pendingExecutions ?? 0;
  const unknownCount = pendingSource?.unknownCount ?? 0;
  const interrupted =
    Boolean(pendingSource?.interrupted) || activeRun?.status === "interrupted";
  const isLoading =
    runsQuery.isLoading ||
    attentionQuery.isLoading ||
    (Boolean(timelineRunId) && timelineQuery.isLoading);

  const refresh = useCallback(async () => {
    if (!normalizedProjectId && !normalizedChatId && !timelineRunId) {
      return;
    }

    await invalidateDurableWorkflow(queryClient, {
      projectId: normalizedProjectId,
      chatId: normalizedChatId,
      runId: timelineRunId,
    });
  }, [normalizedChatId, normalizedProjectId, queryClient, timelineRunId]);

  return {
    activeRun,
    latestRun,
    timeline,
    attention,
    blocking: Boolean(activeRun),
    pendingApprovals,
    pendingExecutions,
    unknownCount,
    interrupted,
    isLoading,
    refresh,
  };
}
