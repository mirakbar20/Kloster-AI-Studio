import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { mergeDurableRunIntoCache } from "@/hooks/use-active-durable-run";
import { commandKeys } from "@/hooks/use-commands";
import { invalidateDurableWorkflow } from "@/hooks/use-durable-workflow";
import { invalidateChat } from "@/hooks/use-chats";
import { appendToMessageCache } from "@/hooks/use-messages";
import type { WorkPlace } from "@/hooks/use-running-work";
import { stagedChangeKeys } from "@/hooks/use-staged-changes";
import { getMessages } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { without } from "@/lib/utils";
import { readChatRunActiveError } from "@/services/durable-agent";
import type { DurableAgentRunnerResult } from "@/services/durable-runner";
import { appendMessage } from "@/services/messages";
import type { DurableAgentRun } from "@/types/durable-agent";

export interface RunFeedback {
  chatId: string;
  tone: "info" | "warning" | "error";
  message: string;
}

export interface AgentLaunchControls {
  signal: AbortSignal;
  onUpdate: (run: DurableAgentRun) => Promise<void>;
  onError: (message: string) => void;
}

interface AgentRunRequest {
  chatId: string;
  projectId: string;
  launch: (controls: AgentLaunchControls) => Promise<DurableAgentRunnerResult>;
  /** Called when the chat already has a run, so the caller can undo what it added for this one. */
  onChatBusy?: () => Promise<void>;
}

/**
 * Drives agent runs, new or continued, one in each chat, and keeps the cached runs and transcripts
 * current.
 */
export function useAgentRunner() {
  const queryClient = useQueryClient();
  const [places, setPlaces] = useState<Record<string, WorkPlace>>({});
  const [feedback, setFeedback] = useState<Record<string, RunFeedback>>({});
  const controllers = useRef(new Map<string, AbortController>());

  useEffect(() => {
    const running = controllers.current;
    return () => {
      for (const controller of running.values()) {
        controller.abort();
      }
    };
  }, []);

  const clearFeedback = (chatId: string) => setFeedback((current) => without(current, chatId));
  const tell = (entry: RunFeedback) =>
    setFeedback((current) => ({ ...current, [entry.chatId]: entry }));

  const settle = async (projectId: string, output: DurableAgentRunnerResult) => {
    const { run } = output;

    await mergeDurableRunIntoCache(queryClient, run);
    await invalidateDurableWorkflow(queryClient, {
      projectId: run.projectId || projectId,
      chatId: run.chatId,
      runId: run.id,
    });

    const explained = !output.error || output.error === run.error;
    if (output.status === "failed" && !explained) {
      tell({
        chatId: run.chatId,
        tone: run.status === "interrupted" ? "warning" : "error",
        message: output.error as string,
      });
    } else {
      clearFeedback(run.chatId);
    }

    if (output.status === "completed" && output.summary) {
      const saved = await appendMessage({
        chatId: run.chatId,
        role: "assistant",
        content: output.summary,
        provider: run.provider,
        modelId: run.modelId,
        status: "complete",
        attachments: [],
      });
      appendToMessageCache(queryClient, saved);
      await invalidateChat(queryClient, run.chatId);
    }
  };

  const start = async ({ chatId, projectId, launch, onChatBusy }: AgentRunRequest) => {
    if (controllers.current.has(chatId)) {
      return;
    }

    const controller = new AbortController();
    controllers.current.set(chatId, controller);
    setPlaces((current) => ({ ...current, [chatId]: { chatId, projectId } }));
    clearFeedback(chatId);

    try {
      const output = await launch({
        signal: controller.signal,
        onUpdate: (run) => mergeDurableRunIntoCache(queryClient, run),
        onError: (message) => {
          if (controllers.current.get(chatId) === controller) {
            tell({ chatId, tone: "error", message });
          }
        },
      });

      await settle(projectId, output);
    } catch (failure) {
      if (controller.signal.aborted) {
        return;
      }

      const busy = readChatRunActiveError(failure);

      if (!busy) {
        tell({ chatId, tone: "error", message: describeError(failure) });
        return;
      }

      await onChatBusy?.();
      await invalidateDurableWorkflow(queryClient, { projectId, chatId, runId: busy.runId });
      tell({
        chatId,
        tone: "warning",
        message: getMessages().chat.problems.alreadyRunning,
      });
    } finally {
      if (controllers.current.get(chatId) === controller) {
        controllers.current.delete(chatId);
        setPlaces((current) => without(current, chatId));
      }

      await invalidateDurableWorkflow(queryClient, { projectId, chatId });
      await queryClient.invalidateQueries({ queryKey: stagedChangeKeys.list(projectId) });
      await queryClient.invalidateQueries({ queryKey: commandKeys.list(projectId) });
    }
  };

  return {
    places,
    feedback,
    clearFeedback,
    start,
    stop: (chatId: string) => controllers.current.get(chatId)?.abort(),
    isRunning: (chatId: string) => controllers.current.has(chatId),
  };
}
