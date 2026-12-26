import type { ChatMessage, SelectedModel } from "@kloster/ai-protocol";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { StreamingMessage } from "@/components/chat/chat-message-list";
import { invalidateChat } from "@/hooks/use-chats";
import { appendToMessageCache } from "@/hooks/use-messages";
import { getMessages } from "@/i18n";
import { describeError, describeRecordedError } from "@/i18n/errors";
import { ANSWER_TOKENS, unusableAnswer } from "@/lib/answer-end";
import { startCompletionStream } from "@/services/ai";
import { appendMessage } from "@/services/messages";
import { errorCode, toErrorMessage } from "@/services/tauri";
import type { ChatMessageStatus } from "@/types/message";

interface CompletionRequest {
  chatId: string;
  projectId: string;
  systemInstructions: string;
  messages: ChatMessage[];
  selected: SelectedModel;
}

/** Streams one Ask answer at a time and saves it when it ends, however it ends. */
export function useCompletionStream() {
  const queryClient = useQueryClient();
  const [streaming, setStreaming] = useState<
    (StreamingMessage & { chatId: string; projectId: string }) | null
  >(null);
  const [problem, setProblem] = useState<{ chatId: string; message: string } | null>(null);
  const activeRef = useRef(false);
  const handleRef = useRef<{ chatId: string; cancel: () => Promise<boolean> } | null>(null);

  useEffect(() => {
    return () => {
      void handleRef.current?.cancel();
    };
  }, []);

  const start = ({
    chatId,
    projectId,
    systemInstructions,
    messages,
    selected,
  }: CompletionRequest) => {
    const onError = (message: string | null) =>
      setProblem(message === null ? null : { chatId, message });

    if (activeRef.current) {
      onError(getMessages().chat.problems.alreadyAnswering);
      return;
    }

    const { provider, model, displayName } = selected;
    let accumulated = "";
    let terminal = false;
    let frame: number | null = null;

    /** Many small pieces can arrive within one frame. They are drawn together. */
    const showText = () => {
      frame ??= requestAnimationFrame(() => {
        frame = null;
        const text = accumulated;
        setStreaming((current) => (current && !terminal ? { ...current, text } : current));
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
        await invalidateChat(queryClient, chatId);
      }
    };

    activeRef.current = true;
    setStreaming({ chatId, projectId, text: "", provider, model, displayName });
    setProblem(null);

    try {
      const handle = startCompletionStream(
        {
          provider,
          model,
          messages,
          systemInstructions,
          settings: { maxTokens: ANSWER_TOKENS, reasoning: selected.reasoning },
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
    problem,
    clearProblem: () => setProblem(null),
    start,
    isActive: () => activeRef.current,
    stop: () => void handleRef.current?.cancel(),
  };
}
