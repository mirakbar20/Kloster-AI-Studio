import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getMessages } from "@/i18n";
import { createChat, deleteChat, listChats, renameChat } from "@/services/chats";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

export function chatKeys(projectId: string | null) {
  return ["chats", projectId] as const;
}

export function useChats(projectId: string | null) {
  return useQuery({
    queryKey: chatKeys(projectId),
    queryFn: () => listChats(projectId as string),
    enabled: isDesktopRuntime() && Boolean(projectId),
    staleTime: 15_000,
  });
}

export function useCreateChat(projectId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => {
      if (!projectId) {
        throw new Error(getMessages().chat.problems.needsProject);
      }

      return createChat(projectId);
    },
    onSuccess: (chat) => {
      useUIStore.getState().setActiveChatId(chat.id);
      void queryClient.invalidateQueries({ queryKey: chatKeys(projectId) });
    },
  });
}

export function useDeleteChat(projectId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteChat(id),
    onSuccess: (_result, id) => {
      const state = useUIStore.getState();

      if (state.activeChatId === id) {
        state.setActiveChatId(null);
      }

      void queryClient.invalidateQueries({ queryKey: chatKeys(projectId) });
    },
  });
}

export function useRenameChat(projectId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => renameChat(id, title),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys(projectId) });
    },
  });
}
