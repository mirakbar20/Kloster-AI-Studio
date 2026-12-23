import { invokeDesktop } from "@/services/tauri";
import type {
  ChatMessageRecord,
  ChatMessageRole,
  ChatMessageStatus,
  MessageAttachment,
  MessageSearchHit,
} from "@/types/message";

export interface AppendMessageInput {
  chatId: string;
  role: ChatMessageRole;
  content: string;
  provider?: string | null;
  modelId?: string | null;
  status: ChatMessageStatus;
  error?: string | null;
  errorCode?: string | null;
  attachments?: MessageAttachment[];
}

export async function listMessages(chatId: string): Promise<ChatMessageRecord[]> {
  return invokeDesktop<ChatMessageRecord[]>("list_messages", { chatId });
}

export async function appendMessage(input: AppendMessageInput): Promise<ChatMessageRecord> {
  return invokeDesktop<ChatMessageRecord>("append_message", {
    chatId: input.chatId,
    role: input.role,
    content: input.content,
    provider: input.provider ?? null,
    modelId: input.modelId ?? null,
    status: input.status,
    error: input.error ?? null,
    errorCode: input.errorCode ?? null,
    attachments: input.attachments ?? [],
  });
}

export async function deleteMessage(id: string): Promise<void> {
  return invokeDesktop<void>("delete_message", { id });
}

export async function searchMessages(
  projectId: string,
  query: string,
): Promise<MessageSearchHit[]> {
  return invokeDesktop<MessageSearchHit[]>("search_messages", { projectId, query });
}
