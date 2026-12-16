import { useQuery } from "@tanstack/react-query";
import { getGitDiff, getGitStatus } from "@/services/git";
import { isDesktopRuntime } from "@/services/tauri";

export const gitKeys = {
  status: (projectId: string | null) => ["git", projectId, "status"] as const,
  diff: (projectId: string | null, path: string | null) =>
    ["git", projectId, "diff", path] as const,
};

export function useGitStatus(projectId: string | null) {
  return useQuery({
    queryKey: gitKeys.status(projectId),
    queryFn: () => getGitStatus(projectId as string),
    enabled: isDesktopRuntime() && Boolean(projectId),
    staleTime: 5_000,
    retry: false,
  });
}

export function useGitDiff(projectId: string | null, path: string | null) {
  return useQuery({
    queryKey: gitKeys.diff(projectId, path),
    queryFn: () => getGitDiff(projectId as string, path as string),
    enabled: isDesktopRuntime() && Boolean(projectId) && Boolean(path),
    staleTime: 5_000,
    retry: false,
  });
}
