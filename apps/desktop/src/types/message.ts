import type { ChatImage } from "@kloster/ai-protocol";

export type ChatMessageRole = "user" | "assistant";

export type ChatMessageStatus = "complete" | "truncated" | "cancelled" | "error";

export interface MessageAttachment {
  name: string;
  relativePath: string;
  content: string;
  size: number;
  truncated: boolean;
  /** A picture. Its `content` is empty then. */
  image?: ChatImage;
}

export interface ChatMessageRecord {
  id: string;
  chatId: string;
  role: ChatMessageRole;
  content: string;
  provider: string | null;
  modelId: string | null;
  status: ChatMessageStatus;
  error: string | null;
  /** The host's code for the error, from which the interface makes its text. */
  errorCode: string | null;
  attachments: MessageAttachment[];
  createdAt: number;
  updatedAt: number;
}

export interface MessageSearchHit {
  messageId: string;
  chatId: string;
  chatTitle: string;
  role: ChatMessageRole;
  snippet: string;
  createdAt: number;
}
