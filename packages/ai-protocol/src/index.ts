export type ProviderId = "openai" | "anthropic" | "google" | "openai-compatible";

export interface ProviderCapabilities {
  streaming: boolean;
  tools: boolean;
  images: boolean;
  usage: boolean;
}

export interface ProviderInfo {
  id: ProviderId;
  displayName: string;
  description: string;
  capabilities: ProviderCapabilities;
  configured: boolean;
  baseUrl: string | null;
}

export interface ModelInfo {
  id: string;
  displayName: string;
  contextWindow: number | null;
  maxOutputTokens: number | null;
  supportsStreaming: boolean | null;
  chatCapable: boolean | null;
}

export interface ModelCatalog {
  provider: ProviderId;
  models: ModelInfo[];
  fetchedAt: number | null;
  cached: boolean;
}

export interface ProviderTestResult {
  provider: ProviderId;
  ok: boolean;
  modelCount: number;
  message: string;
}

export type ChatRole = "user" | "assistant" | "tool";

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ChatMessage {
  role: ChatRole;
  content: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
  toolName?: string;
}

export interface GenerationSettings {
  maxTokens?: number;
}

export interface StreamRequest {
  provider: ProviderId;
  model: string;
  messages: ChatMessage[];
  systemInstructions?: string;
  settings?: GenerationSettings;
  tools?: ToolDefinition[];
}

/** How an answer ended. Only a `complete` answer carries tool calls. */
export type AnswerEnd = "complete" | "cancelled" | "cut_off" | "refused" | "invalid";

export type AiEvent =
  | { type: "text_delta"; text: string }
  | { type: "usage"; inputTokens: number | null; outputTokens: number | null }
  | { type: "completed"; stopReason: string | null; end: AnswerEnd; toolCalls?: ToolCall[] }
  | { type: "error"; code: string; message: string };

export interface SelectedModel {
  provider: ProviderId;
  model: string;
  displayName: string;
}

export const PROVIDER_ORDER: ProviderId[] = ["openai", "anthropic", "google", "openai-compatible"];
