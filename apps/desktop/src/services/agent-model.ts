import type {
  AgentModelMessage,
  AgentModelResponse,
  AgentModelToolCall,
} from "@kloster/agent-core";
import type {
  AiEvent,
  ChatMessage,
  GenerationSettings,
  ProviderId,
  StreamRequest,
  ToolCall,
  ToolDefinition,
} from "@kloster/ai-protocol";
import { ANSWER_TOKENS, unusableAnswer } from "@/lib/answer-end";
import { startCompletionStream, type CompletionStreamHandle } from "@/services/ai";
import { toErrorMessage } from "@/services/tauri";

export interface AgentModelConfig {
  provider: ProviderId;
  model: string;
  systemInstructions: string;
  fallbackSystemInstructions?: string;
  tools?: ToolDefinition[];
  settings?: GenerationSettings;
  startStream?: (
    request: StreamRequest,
    onEvent: (event: AiEvent) => void,
  ) => CompletionStreamHandle;
  allowToolFallback?: boolean;
}

export function toChatMessages(messages: AgentModelMessage[]): ChatMessage[] {
  return messages.map((message) => ({
    role: message.role,
    content: message.content,
    ...(message.toolCalls?.length ? { toolCalls: message.toolCalls } : {}),
    ...(message.toolCallId ? { toolCallId: message.toolCallId } : {}),
    ...(message.toolName ? { toolName: message.toolName } : {}),
  }));
}

function toAgentToolCalls(toolCalls: ToolCall[] | undefined): AgentModelToolCall[] {
  return (toolCalls ?? []).map((call) => ({
    id: call.id,
    name: call.name,
    arguments: call.arguments ?? {},
  }));
}

function runCompletion(
  config: AgentModelConfig,
  messages: AgentModelMessage[],
  tools: ToolDefinition[] | undefined,
  systemInstructions: string,
  signal: AbortSignal,
): Promise<AgentModelResponse> {
  return new Promise<AgentModelResponse>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Agent cancelled.", "AbortError"));
      return;
    }

    let text = "";
    let settled = false;
    let cancelStream: (() => Promise<boolean>) | null = null;

    const finish = (callback: () => void) => {
      if (settled) {
        return;
      }

      settled = true;
      signal.removeEventListener("abort", handleAbort);
      callback();
    };

    const handleAbort = () => {
      void cancelStream?.();
      finish(() => reject(new DOMException("Agent cancelled.", "AbortError")));
    };

    signal.addEventListener("abort", handleAbort, { once: true });

    const request: StreamRequest = {
      provider: config.provider,
      model: config.model,
      messages: toChatMessages(messages),
      systemInstructions,
      settings: config.settings ?? { maxTokens: ANSWER_TOKENS },
      ...(tools?.length ? { tools } : {}),
    };

    const startStream = config.startStream ?? startCompletionStream;
    const handle = startStream(request, (event) => {
      if (event.type === "text_delta") {
        text += event.text;
      } else if (event.type === "completed") {
        finish(() => {
          const problem = unusableAnswer(event.end);
          if (event.end === "cancelled") {
            reject(new DOMException("Agent cancelled.", "AbortError"));
          } else if (problem) {
            reject(new Error(problem));
          } else {
            resolve({
              text,
              toolCalls: toAgentToolCalls(event.toolCalls),
              ...(event.end === "cut_off" ? { cutOff: true } : {}),
            });
          }
        });
      } else if (event.type === "error") {
        finish(() => {
          const failure = new Error(event.message) as Error & { code?: string };
          if ("code" in event && typeof event.code === "string") {
            failure.code = event.code;
          }
          reject(failure);
        });
      }
    });

    cancelStream = handle.cancel;
    void handle.started.catch((error) => {
      finish(() => {
        const failure = error instanceof Error ? error : new Error(toErrorMessage(error));
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          typeof (error as { code?: unknown }).code === "string"
        ) {
          (failure as Error & { code?: string }).code = (error as { code: string }).code;
        }
        reject(failure);
      });
    });
  });
}

const TOOL_FALLBACK_ERROR_CODES = new Set(["provider_tools_unsupported"]);

export function providerErrorCode(error: unknown): string | null {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  return null;
}

export function createAgentModelCaller(config: AgentModelConfig) {
  return async (
    messages: AgentModelMessage[],
    signal: AbortSignal,
  ): Promise<AgentModelResponse> => {
    const tools = config.tools?.length ? config.tools : undefined;
    const hasToolHistory = messages.some((message) => message.role === "tool");

    try {
      return await runCompletion(config, messages, tools, config.systemInstructions, signal);
    } catch (error) {
      const code = providerErrorCode(error);
      if (
        config.allowToolFallback === false ||
        !tools ||
        signal.aborted ||
        hasToolHistory ||
        code === null ||
        !TOOL_FALLBACK_ERROR_CODES.has(code)
      ) {
        throw error;
      }

      const fallbackInstructions =
        config.fallbackSystemInstructions ??
        `${config.systemInstructions}\nTool calling is unavailable. Respond with exactly one JSON object using the legacy actions: plan, tool, finish.`;

      return runCompletion(config, messages, undefined, fallbackInstructions, signal);
    }
  };
}
