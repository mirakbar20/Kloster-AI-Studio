import { useEffect } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  hasActiveWorkflowRecords,
  isActiveCommandExecution,
  isActiveOperationExecution,
  isBlockingDurableRunStatus,
  mergeCommandSummary,
  mergeOperationSummary,
  workflowRefetchInterval,
} from "@/components/durable/workflow-state";
import {
  getDurableCommand,
  getDurableOperation,
  listDurableAgentRuns,
  listDurableCommands,
  listDurableOperations,
} from "@/services/durable-agent";
import { isDesktopRuntime } from "@/services/tauri";
import type { DurableCommandSummary, DurableOperationSummary } from "@/types/durable-agent";

const WORKFLOW_KEY = "durable-workflow";

export const durableWorkflowKeys = {
  all: [WORKFLOW_KEY] as const,
  runs: (chatId: string | null) => [WORKFLOW_KEY, "runs", chatId] as const,
  operations: (runId: string | null) => [WORKFLOW_KEY, "operations", runId] as const,
  operation: (operationId: string | null) => [WORKFLOW_KEY, "operation", operationId] as const,
  commands: (runId: string | null) => [WORKFLOW_KEY, "commands", runId] as const,
  command: (commandId: string | null) => [WORKFLOW_KEY, "command", commandId] as const,
  attention: (projectId: string | null) => [WORKFLOW_KEY, "attention", projectId] as const,
  timeline: (runId: string | null) => [WORKFLOW_KEY, "timeline", runId] as const,
};

export interface DurableWorkflowInvalidation {
  projectId?: string | null;
  chatId?: string | null;
  runId?: string | null;
  operationId?: string | null;
  commandId?: string | null;
}

export function useDurableRuns(chatId: string | null, keepPolling = false) {
  return useQuery({
    queryKey: durableWorkflowKeys.runs(chatId),
    queryFn: () => listDurableAgentRuns(chatId as string),
    enabled: isDesktopRuntime() && Boolean(chatId),
    staleTime: 500,
    retry: false,
    refetchInterval: (query) => {
      const runs = query.state.data;

      if (!runs) {
        return false;
      }

      const needsPolling =
        keepPolling || runs.some((run) => isBlockingDurableRunStatus(run.status));

      return needsPolling ? 1_500 : false;
    },
  });
}

export function useDurableRunWorkflow(runId: string | null, active = true) {
  const operations = useQuery({
    queryKey: durableWorkflowKeys.operations(runId),
    queryFn: () => listDurableOperations(runId as string),
    enabled: isDesktopRuntime() && Boolean(runId),
    staleTime: 500,
    retry: false,
    refetchInterval: (query) =>
      workflowRefetchInterval(
        active,
        hasActiveWorkflowRecords(query.state.data ?? [], []),
      ),
  });

  const commands = useQuery({
    queryKey: durableWorkflowKeys.commands(runId),
    queryFn: () => listDurableCommands(runId as string),
    enabled: isDesktopRuntime() && Boolean(runId),
    staleTime: 500,
    retry: false,
    refetchInterval: (query) =>
      workflowRefetchInterval(
        active,
        hasActiveWorkflowRecords([], query.state.data ?? []),
      ),
  });

  return { operations, commands };
}

export function useDurableOperationDetail(operationId: string | null) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: durableWorkflowKeys.operation(operationId),
    queryFn: () => getDurableOperation(operationId as string),
    enabled: isDesktopRuntime() && Boolean(operationId),
    staleTime: 500,
    retry: false,
    refetchInterval: (detailQuery) => {
      const state = detailQuery.state.data?.summary.executionState;
      return state !== undefined && isActiveOperationExecution(state) ? 1_000 : false;
    },
  });

  const summary = query.data?.summary;

  useEffect(() => {
    if (!summary || !summary.runId) {
      return;
    }
    queryClient.setQueryData<DurableOperationSummary[]>(
      durableWorkflowKeys.operations(summary.runId),
      (current) => mergeOperationSummary(current ?? [], summary),
    );
  }, [queryClient, summary]);

  return query;
}

export function useDurableCommandDetail(commandId: string | null) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: durableWorkflowKeys.command(commandId),
    queryFn: () => getDurableCommand(commandId as string),
    enabled: isDesktopRuntime() && Boolean(commandId),
    staleTime: 500,
    retry: false,
    refetchInterval: (detailQuery) => {
      const state = detailQuery.state.data?.summary.executionState;
      return state !== undefined && isActiveCommandExecution(state) ? 1_000 : false;
    },
  });

  const summary = query.data?.summary;

  useEffect(() => {
    if (!summary || !summary.runId) {
      return;
    }
    queryClient.setQueryData<DurableCommandSummary[]>(
      durableWorkflowKeys.commands(summary.runId),
      (current) => mergeCommandSummary(current ?? [], summary),
    );
  }, [queryClient, summary]);

  return query;
}

export async function invalidateDurableWorkflow(
  queryClient: QueryClient,
  targets: DurableWorkflowInvalidation = {},
) {
  const hasTarget = Boolean(
    targets.projectId ||
      targets.chatId ||
      targets.runId ||
      targets.operationId ||
      targets.commandId,
  );

  if (!hasTarget) {
    await queryClient.invalidateQueries({ queryKey: durableWorkflowKeys.all });
    return;
  }

  const tasks: Promise<void>[] = [];

  if (targets.projectId) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: durableWorkflowKeys.attention(targets.projectId),
      }),
    );
  }

  if (targets.chatId) {
    tasks.push(
      queryClient.invalidateQueries({ queryKey: durableWorkflowKeys.runs(targets.chatId) }),
    );
  }

  if (targets.runId) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: durableWorkflowKeys.timeline(targets.runId),
      }),
      queryClient.invalidateQueries({
        queryKey: durableWorkflowKeys.operations(targets.runId),
      }),
      queryClient.invalidateQueries({
        queryKey: durableWorkflowKeys.commands(targets.runId),
      }),
    );
  }

  if (targets.operationId) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: durableWorkflowKeys.operation(targets.operationId),
      }),
    );
  }

  if (targets.commandId) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: durableWorkflowKeys.command(targets.commandId),
      }),
    );
  }

  await Promise.all(tasks);
}
