import { useQuery } from "@tanstack/react-query";
import { listDirectory, readFilePreview } from "@/services/files";
import { isDesktopRuntime } from "@/services/tauri";

export const fileKeys = {
  directory: (projectId: string | null, relativePath: string) =>
    ["files", projectId, "directory", relativePath] as const,
  preview: (projectId: string | null, relativePath: string | null) =>
    ["files", projectId, "preview", relativePath] as const,
};

export function useDirectoryListing(
  projectId: string | null,
  relativePath: string,
  enabled = true,
) {
  return useQuery({
    queryKey: fileKeys.directory(projectId, relativePath),
    queryFn: () => listDirectory(projectId as string, relativePath),
    enabled: isDesktopRuntime() && Boolean(projectId) && enabled,
    staleTime: 30_000,
  });
}

export function useFilePreview(projectId: string | null, relativePath: string | null) {
  return useQuery({
    queryKey: fileKeys.preview(projectId, relativePath),
    queryFn: () => readFilePreview(projectId as string, relativePath as string),
    enabled: isDesktopRuntime() && Boolean(projectId) && Boolean(relativePath),
    staleTime: 15_000,
  });
}
