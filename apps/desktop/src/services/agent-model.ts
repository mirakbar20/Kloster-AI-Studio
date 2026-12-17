import type {
  AgentModelMessage,
  AgentModelResponse,
  AgentModelToolCall,
} from "@kloster/agent-core";
import type {
  ChatMessage,
  ProviderId,
  StreamRequest,
  ToolCall,
  ToolDefinition,
} from "@kloster/ai-protocol";
import { startCompletionStream } from "@/services/ai";

export interface AgentModelConfig {
  provider: ProviderId;
  model: string;
  systemInstructions: string;
  fallbackSystemInstructions?: string;
  tools?: ToolDefinition[];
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
      settings: { maxTokens: 2_048, temperature: 0.2 },
      ...(tools?.length ? { tools } : {}),
    };

    const handle = startCompletionStream(request, (event) => {
      if (event.type === "text_delta") {
        text += event.text;
      } else if (event.type === "completed") {
        finish(() =>
          resolve({
            text,
            toolCalls: toAgentToolCalls(event.toolCalls),
          }),
        );
      } else if (event.type === "error") {
        finish(() => reject(new Error(event.message)));
      }
    });

    cancelStream = handle.cancel;
    void handle.started.catch((error) => {
      finish(() =>
        reject(error instanceof Error ? error : new Error("The agent model request failed.")),
      );
    });
  });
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
      if (!tools || signal.aborted || hasToolHistory) {
        throw error;
      }

      const fallbackInstructions =
        config.fallbackSystemInstructions ??
        `${config.systemInstructions}\nTool calling is unavailable. Respond with exactly one JSON object using the legacy actions: plan, tool, finish.`;

      return runCompletion(config, messages, undefined, fallbackInstructions, signal);
    }
  };
}
