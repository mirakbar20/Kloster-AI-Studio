export type ProviderId =
  "openai" | "anthropic" | "google" | "openrouter" | "ollama" | "kloster" | "openai-compatible";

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
  /** Kloster in a version of the app that has only its account, without models. */
  accountOnly?: boolean;
}

export interface ModelInfo {
  id: string;
  displayName: string;
  contextWindow: number | null;
  maxOutputTokens: number | null;
  supportsStreaming: boolean | null;
  chatCapable: boolean | null;
  /** What a usual task costs in micro-dollars, when the service says so. */
  taskCost?: number | null;
  /** Whether the free credits of Kloster work for this model. */
  freeCredits?: boolean | null;
  /** Levels of reasoning, from the least to the most, when the service names them. */
  reasoning?: {
    levels: { level: ReasoningLevel; taskCost?: number | null }[];
    /** What the model uses when nothing is chosen. */
    standard: ReasoningLevel | null;
  } | null;
  /** Whether the model sees pictures, when the service says so. */
  images?: boolean | null;
}

export type ReasoningLevel = "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";

/**
 * What is left, in micro-dollars: 1,000,000 is one dollar. `pack` is the part of `paid` that came
 * from bought packs; the interface shows it in credits.
 */
export interface KlosterAccount {
  email: string;
  plan: string;
  planUntil: string | null;
  credits: { free: number; paid: number; pack: number };
  /** Whether the server sells plans and credits. */
  payments: boolean;
  subscription: KlosterSubscription | null;
  /** What each model cost this month, the dearest first. */
  month: { model: string; requests: number; cost: number }[];
}

/** The name is empty and the picture is missing when neither Google nor GitHub gave them. */
export interface KlosterProfile {
  name: string;
  /** A `data:` address that the host has checked. */
  picture: string | null;
}

export interface KlosterSubscription {
  plan: string;
  /** `active`, or why it is not: `on_hold`, `past_due`, `paused`. */
  status: string;
  /** It ends at `nextPayment` instead of renewing. */
  ends: boolean;
  nextPayment: string | null;
}

/** What can be bought. Prices and the credits of plans are in micro-dollars. */
export interface KlosterOffers {
  plans: { id: string; name: string; price: number; credits: number }[];
  pack: { price: number; credits: number };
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

/** A picture in Base64. Its type is `image/png`, `image/jpeg`, or `image/webp`. */
export interface ChatImage {
  mediaType: string;
  data: string;
}

export interface ChatMessage {
  role: ChatRole;
  content: string;
  /** Only in a message of the user. */
  images?: ChatImage[];
  toolCalls?: ToolCall[];
  toolCallId?: string;
  toolName?: string;
}

export interface GenerationSettings {
  maxTokens?: number;
  /** Missing: the model decides itself. */
  reasoning?: ReasoningLevel;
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
  /** Missing: the usual level of the model. */
  reasoning?: ReasoningLevel;
}

export const PROVIDER_ORDER: ProviderId[] = ["openai", "anthropic", "google", "openai-compatible"];
