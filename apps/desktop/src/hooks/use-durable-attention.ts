import { useQuery } from "@tanstack/react-query";
import {
  attentionNeedsDecision,
  isBlockingDurableRunStatus,
} from "@/components/durable/workflow-state";
import { durableWorkflowKeys } from "@/hooks/use-durable-workflow";
import { listDurableAttention } from "@/services/durable-agent";
import { isDesktopRuntime } from "@/services/tauri";
import type { DurableAttentionSummary } from "@/types/durable-agent";

export function useDurableAttention(projectId: string | null | undefined) {
  return useQuery<DurableAttentionSummary[]>({
    queryKey: durableWorkflowKeys.attention(projectId ?? null),
    queryFn: () => listDurableAttention(projectId as string),
    enabled: isDesktopRuntime() && Boolean(projectId),
    staleTime: 500,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.some(
        (row) => isBlockingDurableRunStatus(row.status) || attentionNeedsDecision(row),
      )
        ? 1_500
        : false,
  });
}
