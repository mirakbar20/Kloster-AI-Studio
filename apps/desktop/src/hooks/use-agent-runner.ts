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

/** Drives one agent run, new or continued, and keeps the cached run and transcript current. */
export function useAgentRunner() {
  const queryClient = useQueryClient();
  const [place, setPlace] = useState<WorkPlace | null>(null);
  const [feedback, setFeedback] = useState<RunFeedback | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const settle = async (projectId: string, output: DurableAgentRunnerResult) => {
    const { run } = output;

    await mergeDurableRunIntoCache(queryClient, run);
    await invalidateDurableWorkflow(queryClient, {
      projectId: run.projectId || projectId,
      chatId: run.chatId,
      runId: run.id,
    });

    const explained = !output.error || output.error === run.error;
    setFeedback(
      output.status === "failed" && !explained
        ? {
            chatId: run.chatId,
            tone: run.status === "interrupted" ? "warning" : "error",
            message: output.error as string,
          }
        : null,
    );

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
    if (abortRef.current) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setPlace({ chatId, projectId });
    setFeedback(null);

    try {
      const output = await launch({
        signal: controller.signal,
        onUpdate: (run) => mergeDurableRunIntoCache(queryClient, run),
        onError: (message) => {
          if (abortRef.current === controller) {
            setFeedback({ chatId, tone: "error", message });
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
        setFeedback({ chatId, tone: "error", message: describeError(failure) });
        return;
      }

      await onChatBusy?.();
      await invalidateDurableWorkflow(queryClient, { projectId, chatId, runId: busy.runId });
      setFeedback({
        chatId,
        tone: "warning",
        message: getMessages().chat.problems.alreadyRunning,
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setPlace(null);
      }

      await invalidateDurableWorkflow(queryClient, { projectId, chatId });
      await queryClient.invalidateQueries({ queryKey: stagedChangeKeys.list(projectId) });
      await queryClient.invalidateQueries({ queryKey: commandKeys.list(projectId) });
    }
  };

  return {
    place,
    feedback,
    clearFeedback: () => setFeedback(null),
    start,
    stop: () => abortRef.current?.abort(),
    isRunning: () => abortRef.current !== null,
  };
}
