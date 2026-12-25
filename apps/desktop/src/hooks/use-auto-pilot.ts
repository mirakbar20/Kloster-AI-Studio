import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  collectResumeBlockers,
  commandBlockKind,
  isTerminalDurableRunStatus,
  operationBlockKind,
} from "@/components/durable/workflow-state";
import { invalidateDurableWorkflow } from "@/hooks/use-durable-workflow";
import { describeError } from "@/i18n/errors";
import {
  approveDurableCommand,
  approveDurableOperation,
  executeDurableCommand,
  executeDurableOperation,
} from "@/services/durable-agent";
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
  continuing: boolean;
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

function actionKey(run: DurableAgentRun, action: AutoAction): string {
  if (action.kind === "filePending" || action.kind === "fileExecute") {
    return `${run.id}:${run.runVersion}:${action.kind}:${action.operation.id}:${action.operation.runVersion}`;
  }
  return `${run.id}:${run.runVersion}:${action.kind}:${action.command.id}:${action.command.runVersion}`;
}

/**
 * While the person keeps Autopilot on, approves and runs proposed files and commands,
 * then resumes the run. Unknown outcomes and interrupted runs always stay for the person.
 */
export function useAutoPilot({
  run,
  operations,
  commands,
  loading,
  workError,
  continuing,
  onContinue,
}: UseAutoPilotOptions) {
  const active = useUIStore((state) => state.autoPilot);
  const disableAutoPilot = useUIStore((state) => state.disableAutoPilot);
  const queryClient = useQueryClient();
  const busyRef = useRef(false);
  const lastActionRef = useRef<string | null>(null);
  const resumedRef = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const runId = run?.id ?? null;

  useEffect(() => {
    if (!active) {
      lastActionRef.current = null;
      resumedRef.current = null;
    } else {
      setError(null);
    }
  }, [active]);

  useEffect(() => {
    setError(null);
    lastActionRef.current = null;
    resumedRef.current = null;
  }, [runId]);

  useEffect(() => {
    if (!active || !run || loading || workError || continuing || busyRef.current) {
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

    const action = nextAutoAction(operations, commands);
    if (!action) {
      const blockers = collectResumeBlockers(operations, commands);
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

    void (async () => {
      try {
        if (action.kind === "filePending") {
          const approved = await approveDurableOperation(
            action.operation.id,
            action.operation.runVersion,
          );
          await executeDurableOperation(action.operation.id, approved.summary.runVersion);
        } else if (action.kind === "fileExecute") {
          await executeDurableOperation(action.operation.id, action.operation.runVersion);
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
        setError(describeError(failure));
        disableAutoPilot();
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    })();
  }, [
    active,
    run,
    operations,
    commands,
    loading,
    workError,
    continuing,
    onContinue,
    queryClient,
    disableAutoPilot,
  ]);

  return { active, busy, error };
}
