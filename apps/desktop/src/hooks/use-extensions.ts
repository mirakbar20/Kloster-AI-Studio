import { useQuery } from "@tanstack/react-query";
import { listMcpServers, listSkills } from "@/services/extensions";
import { isDesktopRuntime } from "@/services/tauri";

export const extensionKeys = {
  servers: ["extensions", "mcp"] as const,
  skills: ["extensions", "skills"] as const,
};

export function useMcpServers() {
  return useQuery({
    queryKey: extensionKeys.servers,
    queryFn: listMcpServers,
    enabled: isDesktopRuntime(),
    retry: false,
  });
}

export function useSkills() {
  return useQuery({
    queryKey: extensionKeys.skills,
    queryFn: listSkills,
    enabled: isDesktopRuntime(),
    retry: false,
  });
}
