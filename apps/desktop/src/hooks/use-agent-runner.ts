import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { mergeDurableRunIntoCache } from "@/hooks/use-active-durable-run";
import { commandKeys } from "@/hooks/use-commands";
import { invalidateDurableWorkflow } from "@/hooks/use-durable-workflow";
import { appendToMessageCache } from "@/hooks/use-messages";
import { stagedChangeKeys } from "@/hooks/use-staged-changes";
import { readChatRunActiveError } from "@/services/durable-agent";
import type { DurableAgentRunnerResult } from "@/services/durable-runner";
import { appendMessage } from "@/services/messages";
import { toErrorMessage } from "@/services/tauri";
import type { DurableAgentRun } from "@/types/durable-agent";

export interface RunFeedback {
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

interface AgentRunnerOptions {
  activeChatId: string | null;
  onSaved: (chatId: string) => Promise<void>;
}

/** Drives one agent run, new or continued, and keeps the cached run and transcript current. */
export function useAgentRunner({ activeChatId, onSaved }: AgentRunnerOptions) {
  const queryClient = useQueryClient();
  const [running, setRunning] = useState(false);
  const [feedback, setFeedback] = useState<RunFeedback | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const chatIdRef = useRef<string | null>(null);

  useEffect(() => {
    setFeedback(null);

    if (abortRef.current && chatIdRef.current !== activeChatId) {
      abortRef.current.abort();
      abortRef.current = null;
      chatIdRef.current = null;
      setRunning(false);
    }
  }, [activeChatId]);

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
      await onSaved(run.chatId);
    }
  };

  const start = async ({ chatId, projectId, launch, onChatBusy }: AgentRunRequest) => {
    if (abortRef.current) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    chatIdRef.current = chatId;
    setRunning(true);
    setFeedback(null);

    try {
      const output = await launch({
        signal: controller.signal,
        onUpdate: (run) => mergeDurableRunIntoCache(queryClient, run),
        onError: (message) => {
          if (abortRef.current === controller) {
            setFeedback({ tone: "error", message });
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
        setFeedback({ tone: "error", message: toErrorMessage(failure) });
        return;
      }

      await onChatBusy?.();
      await invalidateDurableWorkflow(queryClient, { projectId, chatId, runId: busy.runId });
      setFeedback({
        tone: "warning",
        message:
          "This chat already has a run in progress. Finish or cancel it before you send another task.",
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        chatIdRef.current = null;
        setRunning(false);
      }

      await invalidateDurableWorkflow(queryClient, { projectId, chatId });
      await queryClient.invalidateQueries({ queryKey: stagedChangeKeys.list(projectId) });
      await queryClient.invalidateQueries({ queryKey: commandKeys.list(projectId) });
    }
  };

  return {
    running,
    feedback,
    clearFeedback: () => setFeedback(null),
    start,
    stop: () => abortRef.current?.abort(),
    isRunningIn: (chatId: string) => running && chatIdRef.current === chatId,
  };
}
