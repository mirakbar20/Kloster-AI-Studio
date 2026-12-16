import { useQuery } from "@tanstack/react-query";
import { listMessages, searchMessages } from "@/services/messages";
import { isDesktopRuntime } from "@/services/tauri";

export const messageKeys = {
  all: ["messages"] as const,
  chat: (chatId: string | null) => ["messages", chatId] as const,
  search: (projectId: string | null, query: string) =>
    ["messages", "search", projectId, query] as const,
};

export function useMessages(chatId: string | null) {
  return useQuery({
    queryKey: messageKeys.chat(chatId),
    queryFn: () => listMessages(chatId as string),
    enabled: isDesktopRuntime() && Boolean(chatId),
    staleTime: 5_000,
  });
}

export function useMessageSearch(projectId: string | null, query: string | null) {
  return useQuery({
    queryKey: messageKeys.search(projectId, query ?? ""),
    queryFn: () => searchMessages(projectId as string, query as string),
    enabled: isDesktopRuntime() && Boolean(projectId) && Boolean(query && query.length >= 2),
    staleTime: 5_000,
    retry: false,
  });
}
