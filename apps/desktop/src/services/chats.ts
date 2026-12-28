import { invokeDesktop } from "@/services/tauri";
import type { ChatShell } from "@/types/project";

export async function listChats(projectId: string): Promise<ChatShell[]> {
  return invokeDesktop<ChatShell[]>("list_chats", { projectId });
}

export async function createChat(projectId: string, title?: string): Promise<ChatShell> {
  return invokeDesktop<ChatShell>("create_chat", { projectId, title });
}

export async function deleteChat(id: string): Promise<void> {
  return invokeDesktop<void>("delete_chat", { id });
}

export async function renameChat(id: string, title: string): Promise<ChatShell> {
  return invokeDesktop<ChatShell>("rename_chat", { id, title });
}

/** Asks for a place in the window of the system. False when the person chose none. */
export async function exportChat(chatId: string): Promise<boolean> {
  return invokeDesktop<boolean>("export_chat", { chatId });
}
