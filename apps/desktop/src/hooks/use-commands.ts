import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveCommand,
  cancelCommand,
  getCommand,
  listCommands,
  rejectCommand,
} from "@/services/commands";
import { isDesktopRuntime } from "@/services/tauri";
import type { CommandStreamEvent } from "@/types/command";

export const commandKeys = {
  list: (projectId: string | null) => ["commands", projectId] as const,
  detail: (id: string | null) => ["commands", "detail", id] as const,
};

export function useCommands(projectId: string | null) {
  return useQuery({
    queryKey: commandKeys.list(projectId),
    queryFn: () => listCommands(projectId as string),
    enabled: isDesktopRuntime() && Boolean(projectId),
    staleTime: 3_000,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.some((command) => command.status === "running") ? 700 : false,
  });
}

export function useCommand(id: string | null) {
  return useQuery({
    queryKey: commandKeys.detail(id),
    queryFn: () => getCommand(id as string),
    enabled: isDesktopRuntime() && Boolean(id),
    retry: false,
    refetchInterval: (query) => (query.state.data?.summary.status === "running" ? 700 : false),
  });
}

function invalidate(commandId: string, projectId: string | null) {
  return (queryClient: ReturnType<typeof useQueryClient>) => {
    void queryClient.invalidateQueries({ queryKey: commandKeys.list(projectId) });
    void queryClient.invalidateQueries({ queryKey: commandKeys.detail(commandId) });
  };
}

export function useApproveCommand(projectId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, onEvent }: { id: string; onEvent?: (event: CommandStreamEvent) => void }) =>
      approveCommand(id, onEvent),
    onSettled: (_result, _error, variables) => invalidate(variables.id, projectId)(queryClient),
  });
}

export function useRejectCommand(projectId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: rejectCommand,
    onSettled: (_result, _error, id) => invalidate(id, projectId)(queryClient),
  });
}

export function useCancelCommand(projectId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: cancelCommand,
    onSettled: (_result, _error, id) => invalidate(id, projectId)(queryClient),
  });
}
