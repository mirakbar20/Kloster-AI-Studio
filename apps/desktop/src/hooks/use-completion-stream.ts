import type { ChatMessage, SelectedModel } from "@kloster/ai-protocol";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { StreamingMessage } from "@/components/chat/chat-message-list";
import { appendToMessageCache } from "@/hooks/use-messages";
import { getMessages } from "@/i18n";
import { describeError, describeRecordedError } from "@/i18n/errors";
import { ANSWER_TOKENS, unusableAnswer } from "@/lib/answer-end";
import { startCompletionStream } from "@/services/ai";
import { appendMessage } from "@/services/messages";
import { errorCode, toErrorMessage } from "@/services/tauri";
import type { ChatMessageStatus } from "@/types/message";

interface CompletionStreamOptions {
  activeChatId: string | null;
  systemInstructions: string;
  onError: (message: string | null) => void;
  onSaved: (chatId: string) => Promise<void>;
}

/** Streams one Ask answer at a time and saves it when it ends, however it ends. */
export function useCompletionStream({
  activeChatId,
  systemInstructions,
  onError,
  onSaved,
}: CompletionStreamOptions) {
  const queryClient = useQueryClient();
  const [streaming, setStreaming] = useState<(StreamingMessage & { chatId: string }) | null>(null);
  const activeRef = useRef(false);
  const handleRef = useRef<{ chatId: string; cancel: () => Promise<boolean> } | null>(null);

  useEffect(() => {
    if (handleRef.current && handleRef.current.chatId !== activeChatId) {
      void handleRef.current.cancel();
      handleRef.current = null;
      activeRef.current = false;
      setStreaming(null);
    }
  }, [activeChatId]);

  useEffect(() => {
    return () => {
      void handleRef.current?.cancel();
    };
  }, []);

  const start = (chatId: string, messages: ChatMessage[], selected: SelectedModel) => {
    if (activeRef.current) {
      onError(getMessages().chat.problems.alreadyAnswering);
      return;
    }

    const { provider, model, displayName } = selected;
    let accumulated = "";
    let terminal = false;

    const finish = async (
      status: ChatMessageStatus,
      problem: { code: string | null; message: string } | null = null,
    ) => {
      if (terminal) {
        return;
      }

      terminal = true;
      activeRef.current = false;
      handleRef.current = null;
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
        setStreaming(null);
        // A saved answer names its problem in the conversation.
        if (problem && !shown) {
          onError(describeRecordedError(problem.code, problem.message));
        }
        await onSaved(chatId);
      }
    };

    activeRef.current = true;
    setStreaming({ chatId, text: "", provider, model, displayName });
    onError(null);

    try {
      const handle = startCompletionStream(
        {
          provider,
          model,
          messages,
          systemInstructions,
          settings: { maxTokens: ANSWER_TOKENS },
        },
        (event) => {
          if (terminal) {
            return;
          }

          if (event.type === "text_delta") {
            accumulated += event.text;
            setStreaming((current) =>
              current ? { ...current, text: current.text + event.text } : current,
            );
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

      handleRef.current = { chatId, cancel: handle.cancel };

      void handle.started.catch((startError) => {
        void finish("error", { code: errorCode(startError), message: toErrorMessage(startError) });
      });
    } catch (startError) {
      activeRef.current = false;
      setStreaming(null);
      onError(describeError(startError));
    }
  };

  return {
    streaming,
    start,
    isActive: () => activeRef.current,
    isActiveIn: (chatId: string) => handleRef.current?.chatId === chatId,
    stop: () => void handleRef.current?.cancel(),
  };
}
