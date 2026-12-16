import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  applyStagedChange,
  getStagedChange,
  listStagedChanges,
  rejectStagedChange,
} from "@/services/staged-changes";
import { isDesktopRuntime } from "@/services/tauri";

export const stagedChangeKeys = {
  list: (projectId: string | null) => ["staged-changes", projectId] as const,
  detail: (id: string | null) => ["staged-changes", "detail", id] as const,
};

export function useStagedChanges(projectId: string | null) {
  return useQuery({
    queryKey: stagedChangeKeys.list(projectId),
    queryFn: () => listStagedChanges(projectId as string),
    enabled: isDesktopRuntime() && Boolean(projectId),
    staleTime: 5_000,
    retry: false,
  });
}

export function useStagedChange(id: string | null) {
  return useQuery({
    queryKey: stagedChangeKeys.detail(id),
    queryFn: () => getStagedChange(id as string),
    enabled: isDesktopRuntime() && Boolean(id),
    staleTime: 5_000,
    retry: false,
  });
}

export function useApplyStagedChange(projectId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => applyStagedChange(id),
    onSettled: (_result, _error, id) => {
      void queryClient.invalidateQueries({ queryKey: stagedChangeKeys.list(projectId) });
      void queryClient.invalidateQueries({ queryKey: stagedChangeKeys.detail(id) });
      if (projectId) {
        void queryClient.invalidateQueries({ queryKey: ["files", projectId] });
      }
    },
  });
}

export function useRejectStagedChange(projectId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => rejectStagedChange(id),
    onSettled: (_result, _error, id) => {
      void queryClient.invalidateQueries({ queryKey: stagedChangeKeys.list(projectId) });
      void queryClient.invalidateQueries({ queryKey: stagedChangeKeys.detail(id) });
    },
  });
}
