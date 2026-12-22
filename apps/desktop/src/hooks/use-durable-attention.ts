import { useQuery } from "@tanstack/react-query";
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
      query.state.data && query.state.data.length > 0 ? 1_500 : false,
  });
}
