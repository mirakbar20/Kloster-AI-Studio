import { CONTEXT_LIMITS } from "@kloster/agent-core";
import type { ChatMessage, ProviderId } from "@kloster/ai-protocol";
import { ANSWER_TOKENS } from "@/lib/answer-end";
import { listProviderModels } from "@/services/ai";

/** How much a model can take in and write at once, in the units that requests are built from. */
export interface ModelMemory {
  contextChars: number;
  answerTokens: number;
}

/** English code has more characters in a token, Cyrillic fewer. */
const CHARS_PER_TOKEN = 2.5;
/** Below this not even the instructions and the tools fit. */
const LEAST_CHARS = 24_000;

export function memoryFor(contextWindow: number | null): ModelMemory {
  if (!contextWindow || contextWindow <= 0) {
    return { contextChars: CONTEXT_LIMITS.defaultDurableChars, answerTokens: ANSWER_TOKENS };
  }

  const answerTokens = Math.max(1, Math.min(ANSWER_TOKENS, Math.floor(contextWindow / 4)));
  const contextChars = Math.floor((contextWindow - answerTokens) * CHARS_PER_TOKEN);
  return {
    contextChars: Math.min(CONTEXT_LIMITS.maxDurableChars, Math.max(LEAST_CHARS, contextChars)),
    answerTokens,
  };
}

/** What the service says about the model. A list that cannot be read must not stop the work. */
export async function readModelMemory(provider: ProviderId, model: string): Promise<ModelMemory> {
  const catalog = await listProviderModels(provider).catch(() => null);
  return memoryFor(catalog?.models.find(({ id }) => id === model)?.contextWindow ?? null);
}

/** Leaves out the oldest messages until the rest fits. The newest one always stays. */
export function fitMessages(messages: ChatMessage[], room: number): ChatMessage[] {
  let left = room;
  let first = messages.length - 1;

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    left -= messages[index].content.length;
    if (left < 0 && index < messages.length - 1) {
      break;
    }
    first = index;
  }

  const kept = messages.slice(Math.max(first, 0));
  // Some services accept only a conversation that the person begins.
  while (kept.length > 1 && kept[0].role !== "user") {
    kept.shift();
  }
  return kept;
}
