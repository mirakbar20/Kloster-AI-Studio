import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  mergeDurableRunSummary,
  shouldPollDurableRunTimeline,
} from "@/components/durable/workflow-state";
import { durableWorkflowKeys } from "@/hooks/use-durable-workflow";
import { getDurableRunTimeline } from "@/services/durable-agent";
import { isDesktopRuntime } from "@/services/tauri";
import type { DurableAgentRun } from "@/types/durable-agent";

export function useDurableRunTimeline(runId: string | null | undefined) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: durableWorkflowKeys.timeline(runId ?? null),
    queryFn: () => getDurableRunTimeline(runId as string),
    enabled: isDesktopRuntime() && Boolean(runId),
    staleTime: 500,
    retry: false,
    refetchInterval: (timelineQuery) => {
      const timeline = timelineQuery.state.data;

      if (!timeline) {
        return false;
      }

      return shouldPollDurableRunTimeline(timeline) ? 1_000 : false;
    },
  });

  const run = query.data?.run;

  useEffect(() => {
    if (!run) {
      return;
    }

    queryClient.setQueryData<DurableAgentRun[]>(
      durableWorkflowKeys.runs(run.chatId),
      (current) => mergeDurableRunSummary(current ?? [], run),
    );
  }, [queryClient, run]);

  return query;
}
