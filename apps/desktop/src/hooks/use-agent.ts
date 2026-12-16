import { useQuery } from "@tanstack/react-query";
import { listAgentRuns, listAgentSteps } from "@/services/agent";
import { isDesktopRuntime } from "@/services/tauri";

export const agentKeys = {
  runs: (chatId: string | null) => ["agent", "runs", chatId] as const,
  steps: (runId: string | null) => ["agent", "steps", runId] as const,
};

export function useAgentRuns(chatId: string | null) {
  return useQuery({
    queryKey: agentKeys.runs(chatId),
    queryFn: () => listAgentRuns(chatId as string),
    enabled: isDesktopRuntime() && Boolean(chatId),
    staleTime: 5_000,
    retry: false,
  });
}

export function useAgentSteps(runId: string | null) {
  return useQuery({
    queryKey: agentKeys.steps(runId),
    queryFn: () => listAgentSteps(runId as string),
    enabled: isDesktopRuntime() && Boolean(runId),
    staleTime: 5_000,
    retry: false,
  });
}
