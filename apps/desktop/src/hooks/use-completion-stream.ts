import type { ChatMessage, SelectedModel } from "@kloster/ai-protocol";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { StreamingMessage } from "@/components/chat/chat-message-list";
import { invalidateChat } from "@/hooks/use-chats";
import { appendToMessageCache } from "@/hooks/use-messages";
import { getMessages } from "@/i18n";
import { describeError, describeRecordedError } from "@/i18n/errors";
import { unusableAnswer } from "@/lib/answer-end";
import { without } from "@/lib/utils";
import { startCompletionStream } from "@/services/ai";
import { appendMessage } from "@/services/messages";
import { fitMessages, readModelMemory } from "@/services/model-memory";
import { describeProjectRules, readProjectRules } from "@/services/project-rules";
import { errorCode, toErrorMessage } from "@/services/tauri";
import type { ChatMessageStatus } from "@/types/message";

interface CompletionRequest {
  chatId: string;
  projectId: string;
  systemInstructions: string;
  messages: ChatMessage[];
  selected: SelectedModel;
}

export type RunningAnswer = StreamingMessage & { chatId: string; projectId: string };

interface Handle {
  stopped: boolean;
  cancel: () => Promise<boolean>;
}

/** Streams Ask answers, one in each chat, and saves each when it ends, however it ends. */
export function useCompletionStream() {
  const queryClient = useQueryClient();
  const [streaming, setStreaming] = useState<Record<string, RunningAnswer>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const handles = useRef(new Map<string, Handle>());

  useEffect(() => {
    const running = handles.current;
    return () => {
      for (const handle of running.values()) {
        handle.stopped = true;
        void handle.cancel();
      }
    };
  }, []);

  const clearProblem = (chatId: string) => setProblems((current) => without(current, chatId));

  const start = ({
    chatId,
    projectId,
    systemInstructions,
    messages,
    selected,
  }: CompletionRequest) => {
    const onError = (message: string) =>
      setProblems((current) => ({ ...current, [chatId]: message }));

    if (handles.current.has(chatId)) {
      onError(getMessages().chat.problems.alreadyAnswering);
      return;
    }

    const { provider, model, displayName } = selected;
    const handle: Handle = { stopped: false, cancel: async () => true };
    let accumulated = "";
    let terminal = false;
    let frame: number | null = null;

    /** Many small pieces can arrive within one frame. They are drawn together. */
    const showText = () => {
      frame ??= requestAnimationFrame(() => {
        frame = null;
        const text = accumulated;
        setStreaming((current) =>
          current[chatId] && !terminal
            ? { ...current, [chatId]: { ...current[chatId], text } }
            : current,
        );
      });
    };

    const finish = async (
      status: ChatMessageStatus,
      problem: { code: string | null; message: string } | null = null,
    ) => {
      if (terminal) {
        return;
      }

      terminal = true;
      handles.current.delete(chatId);
      let shown = false;

      try {
        const saved = await appendMessage({
          chatId,
          role: "assistant",
          content: accumulated,
          provider,
          modelId: model,
          status,
          error: problem?.message.slice(0, 2_000) ?? null,
          errorCode: problem?.code ?? null,
          attachments: [],
        });

        appendToMessageCache(queryClient, saved);
        shown = true;
      } catch (persistError) {
        onError(describeError(persistError));
      } finally {
        setStreaming((current) => without(current, chatId));
        // A saved answer names its problem in the conversation.
        if (problem && !shown) {
          onError(describeRecordedError(problem.code, problem.message) ?? problem.message);
        }
        await invalidateChat(queryClient, chatId);
      }
    };

    const fail = (error: unknown) =>
      finish("error", { code: errorCode(error), message: toErrorMessage(error) });

    const send = async () => {
      const [memory, rules] = await Promise.all([
        readModelMemory(provider, model),
        // A question can be answered without the folder of the project.
        readProjectRules(projectId).catch(() => null),
      ]);

      if (handle.stopped) {
        await finish("cancelled");
        return;
      }

      const instructions = [
        systemInstructions,
        describeProjectRules(rules, Math.floor(memory.contextChars / 4)),
      ]
        .filter(Boolean)
        .join("\n\n");
      const answer = startCompletionStream(
        {
          provider,
          model,
          messages: fitMessages(messages, memory.contextChars - instructions.length),
          systemInstructions: instructions,
          settings: { maxTokens: memory.answerTokens, reasoning: selected.reasoning },
        },
        (event) => {
          if (terminal) {
            return;
          }

          if (event.type === "text_delta") {
            accumulated += event.text;
            showText();
          } else if (event.type === "completed") {
            const problem = unusableAnswer(event.end);
            if (problem) {
              void finish("error", { code: null, message: problem });
            } else if (event.end === "cut_off") {
              void finish("truncated");
            } else {
              void finish(event.end === "cancelled" ? "cancelled" : "complete");
            }
          } else if (event.type === "error") {
            void finish("error", { code: errorCode(event), message: event.message });
          }
        },
      );

      handle.cancel = answer.cancel;
      await answer.started;
    };

    handles.current.set(chatId, handle);
    setStreaming((current) => ({
      ...current,
      [chatId]: { chatId, projectId, text: "", provider, model, displayName },
    }));
    clearProblem(chatId);
    void send().catch(fail);
  };

  return {
    streaming,
    problems,
    clearProblem,
    start,
    isActive: (chatId: string) => handles.current.has(chatId),
    stop: (chatId: string) => {
      const handle = handles.current.get(chatId);
      if (handle) {
        handle.stopped = true;
        void handle.cancel();
      }
    },
  };
}
