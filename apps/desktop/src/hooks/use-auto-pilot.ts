import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { commandTexts } from "@/components/durable/mcp-call-review";
import { recordedProblem } from "@/components/durable/item-state";
import {
  collectResumeBlockers,
  commandBlockKind,
  isTerminalDurableRunStatus,
  operationBlockKind,
} from "@/components/durable/workflow-state";
import { describeFileExecution } from "@/hooks/use-durable-decisions";
import { invalidateDurableWorkflow } from "@/hooks/use-durable-workflow";
import { getMessages } from "@/i18n";
import { describeError } from "@/i18n/errors";
import {
  approveDurableCommand,
  approveDurableOperation,
  executeDurableCommand,
  executeDurableOperation,
} from "@/services/durable-agent";
import { reachedLimit } from "@/services/run-limits";
import { useUIStore } from "@/stores/ui-store";
import type {
  DurableAgentRun,
  DurableCommandSummary,
  DurableOperationSummary,
} from "@/types/durable-agent";

interface UseAutoPilotOptions {
  run: DurableAgentRun | null;
  operations: DurableOperationSummary[];
  commands: DurableCommandSummary[];
  loading: boolean;
  workError: unknown;
  /** This task or another one is at work, so nothing may be decided now. */
  waiting: boolean;
  onContinue?: (run: DurableAgentRun) => void;
}

type AutoAction =
  | { kind: "filePending"; operation: DurableOperationSummary }
  | { kind: "fileExecute"; operation: DurableOperationSummary }
  | { kind: "commandApprove"; command: DurableCommandSummary }
  | { kind: "commandExecute"; command: DurableCommandSummary };

function nextAutoAction(
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
): AutoAction | null {
  const pendingOperation = operations.find(
    (operation) => operationBlockKind(operation) === "pending",
  );
  if (pendingOperation) {
    return { kind: "filePending", operation: pendingOperation };
  }

  const readyOperation = operations.find(
    (operation) => operationBlockKind(operation) === "notExecuted",
  );
  if (readyOperation) {
    return { kind: "fileExecute", operation: readyOperation };
  }

  const pendingCommand = commands.find((command) => commandBlockKind(command) === "pending");
  if (pendingCommand) {
    return { kind: "commandApprove", command: pendingCommand };
  }

  const readyCommand = commands.find((command) => commandBlockKind(command) === "notExecuted");
  if (readyCommand) {
    return { kind: "commandExecute", command: readyCommand };
  }

  return null;
}

/** Why Autopilot has to hand over to the person, or null while nothing went wrong. */
function reasonToStop(
  operations: DurableOperationSummary[],
  commands: DurableCommandSummary[],
  since: number,
): string | null {
  const { notices } = getMessages().run;
  const isNew = (item: DurableOperationSummary | DurableCommandSummary) =>
    (item.finishedAt ?? item.updatedAt) >= since;

  if (operations.some((operation) => operationBlockKind(operation) === "unknown")) {
    return notices.fileUnknown;
  }

  const unknown = commands.find((command) => commandBlockKind(command)?.startsWith("unknown"));
  if (unknown) {
    return commandTexts(getMessages(), unknown).unknown;
  }

  const failedFile = operations.find(
    (operation) => operation.executionState === "failed" && isNew(operation),
  );
  if (failedFile) {
    return recordedProblem(failedFile) ?? notices.fileFailed;
  }

  const cancelled = commands.find(
    (command) =>
      (command.executionState === "cancelled" || command.decisionState === "cancelled") &&
      isNew(command),
  );
  if (cancelled) {
    const texts = commandTexts(getMessages(), cancelled);
    return cancelled.executionState === "cancelled" ? texts.cancelled : texts.notRun;
  }

  const failedCommand = commands.find(
    (command) =>
      (command.executionState === "failed" || command.executionState === "timed_out") &&
      isNew(command),
  );
  return failedCommand
    ? (recordedProblem(failedCommand) ?? commandTexts(getMessages(), failedCommand).failed)
    : null;
}

function actionKey(run: DurableAgentRun, action: AutoAction): string {
  if (action.kind === "filePending" || action.kind === "fileExecute") {
    return `${run.id}:${run.runVersion}:${action.kind}:${action.operation.id}:${action.operation.runVersion}`;
  }
  return `${run.id}:${run.runVersion}:${action.kind}:${action.command.id}:${action.command.runVersion}`;
}

/**
 * In the one task that the person turned Autopilot on for, approves and runs proposed files and
 * commands, then resumes the run. A failed, stopped, or unknown outcome turns it off, and a used-up
 * step limit or an interrupted run waits for the person.
 */
export function useAutoPilot({
  run,
  operations,
  commands,
  loading,
  workError,
  waiting,
  onContinue,
}: UseAutoPilotOptions) {
  const runId = run?.id ?? null;
  const chatId = run?.chatId ?? null;
  const since = useUIStore((state) =>
    chatId !== null && state.autoPilot?.chatId === chatId ? state.autoPilot.since : null,
  );
  const active = since !== null;
  const stopAutoPilot = useUIStore((state) => state.stopAutoPilot);
  const error = useUIStore((state) =>
    runId !== null && state.autoPilotStop?.runId === runId ? state.autoPilotStop.reason : null,
  );
  const queryClient = useQueryClient();
  const busyRef = useRef(false);
  const lastActionRef = useRef<string | null>(null);
  const resumedRef = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    lastActionRef.current = null;
    resumedRef.current = null;
  }, [since, runId]);

  useEffect(() => {
    if (since === null || !run || loading || workError || waiting || busy || busyRef.current) {
      return;
    }
    if (isTerminalDurableRunStatus(run.status)) {
      return;
    }
    if (run.status !== "awaiting_approval" && run.status !== "awaiting_operation_results") {
      return;
    }
    if (
      operations.some((operation) => operationBlockKind(operation) === "running") ||
      commands.some((command) => commandBlockKind(command) === "running")
    ) {
      return;
    }

    const problem = reasonToStop(operations, commands, since);
    if (problem !== null) {
      stopAutoPilot(run.id, problem);
      return;
    }

    const action = nextAutoAction(operations, commands);
    if (!action) {
      const blockers = collectResumeBlockers(operations, commands);
      // Going on past a limit costs more of the person's money, so only the person allows it.
      if (reachedLimit(run) !== null) {
        return;
      }
      if (run.status === "awaiting_operation_results" && blockers.length === 0 && onContinue) {
        const resumeKey = `${run.id}:${run.runVersion}`;
        if (resumedRef.current === resumeKey) {
          return;
        }
        resumedRef.current = resumeKey;
        onContinue(run);
      }
      return;
    }

    const key = actionKey(run, action);
    if (lastActionRef.current === key) {
      return;
    }

    lastActionRef.current = key;
    busyRef.current = true;
    setBusy(true);

    const executeFile = async (id: string, runVersion: number) => {
      const { error: problem } = describeFileExecution(
        await executeDurableOperation(id, runVersion),
      );
      if (problem) {
        stopAutoPilot(run.id, problem);
      }
    };

    void (async () => {
      try {
        if (action.kind === "filePending") {
          const approved = await approveDurableOperation(
            action.operation.id,
            action.operation.runVersion,
          );
          await executeFile(action.operation.id, approved.summary.runVersion);
        } else if (action.kind === "fileExecute") {
          await executeFile(action.operation.id, action.operation.runVersion);
        } else if (action.kind === "commandApprove") {
          const approved = await approveDurableCommand(
            action.command.id,
            action.command.runVersion,
            true,
          );
          await executeDurableCommand(action.command.id, approved.summary.runVersion);
        } else {
          await executeDurableCommand(action.command.id, action.command.runVersion);
        }

        await invalidateDurableWorkflow(queryClient, {
          projectId: run.projectId,
          chatId: run.chatId,
          runId: run.id,
          ...(action.kind === "filePending" || action.kind === "fileExecute"
            ? { operationId: action.operation.id }
            : { commandId: action.command.id }),
        });
      } catch (failure) {
        stopAutoPilot(run.id, describeError(failure));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    })();
  }, [
    since,
    busy,
    run,
    operations,
    commands,
    loading,
    workError,
    waiting,
    onContinue,
    queryClient,
    stopAutoPilot,
  ]);

  return { active, busy, error };
}
