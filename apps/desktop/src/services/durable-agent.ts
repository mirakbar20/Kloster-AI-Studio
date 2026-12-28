import { Channel } from "@tauri-apps/api/core";
import type { AiEvent, StreamRequest } from "@kloster/ai-protocol";
import { invokeDesktop, noteCommandProblem } from "@/services/tauri";
import type { CompletionStreamHandle } from "@/services/ai";
import type {
  CommitModelResponseInput,
  CreateDurableAgentRunInput,
  DurableAgentRun,
  DurableAttentionSummary,
  DurableCommandDetail,
  DurableCommandSummary,
  DurableCommandVerificationOutcome,
  DurableCommitResult,
  DurableModelAllocation,
  DurableOperationDetail,
  DurableOperationExecutionResult,
  DurableOperationSummary,
  DurableResumeResult,
  DurableRunTimeline,
  DurableToolCallConsumption,
  DurableTranscriptMessage,
  LeaseToken,
  LimitExtension,
} from "@/types/durable-agent";

export interface DurableCompletionStreamBinding {
  runId: string;
  attemptId: string;
  token: LeaseToken;
}

export function startDurableCompletionStream(
  request: StreamRequest,
  binding: DurableCompletionStreamBinding,
  onEvent: (event: AiEvent) => void,
): CompletionStreamHandle {
  const requestId = crypto.randomUUID();
  const channel = new Channel<AiEvent>();
  channel.onmessage = (event) => {
    if (event.type === "error") {
      noteCommandProblem("stream_durable_completion", event);
    }
    onEvent(event);
  };

  const started = invokeDesktop<void>("stream_durable_completion", {
    requestId,
    runId: binding.runId,
    attemptId: binding.attemptId,
    token: binding.token,
    request,
    onEvent: channel,
  });

  return {
    requestId,
    started,
    cancel: () => invokeDesktop<boolean>("cancel_stream", { requestId }),
  };
}

export async function buildProjectContextSnapshot(projectId: string): Promise<string> {
  return invokeDesktop<string>("build_project_context_snapshot", { projectId });
}

export async function refreshDurableRunContext(
  runId: string,
  expectedRunVersion: number,
  reason: string | null = null,
): Promise<DurableAgentRun> {
  return invokeDesktop<DurableAgentRun>("refresh_durable_run_context", {
    runId,
    expectedRunVersion,
    reason,
  });
}

export async function createDurableAgentRun(
  input: CreateDurableAgentRunInput,
): Promise<DurableAgentRun> {
  return invokeDesktop<DurableAgentRun>("create_durable_agent_run", { input });
}

export async function getDurableAgentRun(runId: string): Promise<DurableAgentRun> {
  return invokeDesktop<DurableAgentRun>("get_durable_agent_run", { runId });
}

export async function cancelAgentRun(
  runId: string,
  expectedRunVersion: number,
): Promise<DurableAgentRun> {
  return invokeDesktop<DurableAgentRun>("cancel_agent_run", { runId, expectedRunVersion });
}

export async function recoverAgentRun(
  runId: string,
  token?: LeaseToken | null,
): Promise<DurableAgentRun> {
  return invokeDesktop<DurableAgentRun>("recover_agent_run", { runId, token: token ?? null });
}

export async function acquireAgentLease(
  runId: string,
  expectedRunVersion?: number,
): Promise<LeaseToken> {
  return invokeDesktop<LeaseToken>("acquire_agent_lease", {
    runId,
    expectedRunVersion: expectedRunVersion ?? null,
  });
}

export async function renewAgentLease(token: LeaseToken): Promise<LeaseToken> {
  return invokeDesktop<LeaseToken>("renew_agent_lease", { token });
}

export async function releaseAgentLease(token: LeaseToken): Promise<DurableAgentRun> {
  return invokeDesktop<DurableAgentRun>("release_agent_lease", { token });
}

export async function allocateModelRequest(
  token: LeaseToken,
  retryOfAttemptId?: string,
): Promise<DurableModelAllocation> {
  return invokeDesktop<DurableModelAllocation>("allocate_model_request", {
    token,
    retryOfAttemptId: retryOfAttemptId ?? null,
  });
}

export async function commitModelResponse(
  input: CommitModelResponseInput,
): Promise<DurableCommitResult> {
  return invokeDesktop<DurableCommitResult>("commit_model_response", { input });
}

export async function consumeDurableToolCall(
  token: LeaseToken,
  modelRequestId: string,
  toolCallId: string,
): Promise<DurableToolCallConsumption> {
  return invokeDesktop<DurableToolCallConsumption>("consume_durable_tool_call", {
    token,
    modelRequestId,
    toolCallId,
  });
}

export async function failModelRequest(
  token: LeaseToken,
  modelRequestId: string,
  errorMessage: string,
  errorCode?: string,
): Promise<DurableAgentRun> {
  return invokeDesktop<DurableAgentRun>("fail_model_request", {
    token,
    modelRequestId,
    errorCode: errorCode ?? null,
    errorMessage,
  });
}

export async function suspendAgentModelRequest(
  token: LeaseToken,
  modelRequestId: string,
  errorMessage: string,
  errorCode?: string,
): Promise<DurableAgentRun> {
  return invokeDesktop<DurableAgentRun>("suspend_agent_model_request", {
    token,
    modelRequestId,
    errorCode: errorCode ?? null,
    errorMessage,
  });
}

export async function listDurableOperations(runId: string): Promise<DurableOperationSummary[]> {
  return invokeDesktop<DurableOperationSummary[]>("list_durable_operations", {
    runId,
  });
}

export async function listPendingDurableOperations(
  runId: string,
): Promise<DurableOperationSummary[]> {
  return invokeDesktop<DurableOperationSummary[]>("list_pending_durable_operations", { runId });
}

export async function getDurableOperation(operationId: string): Promise<DurableOperationDetail> {
  return invokeDesktop<DurableOperationDetail>("get_durable_operation", {
    operationId,
  });
}

export async function approveDurableOperation(
  operationId: string,
  expectedRunVersion: number,
): Promise<DurableOperationDetail> {
  return invokeDesktop<DurableOperationDetail>("approve_durable_operation", {
    operationId,
    expectedRunVersion,
  });
}

export async function rejectDurableOperation(
  operationId: string,
  expectedRunVersion: number,
): Promise<DurableOperationDetail> {
  return invokeDesktop<DurableOperationDetail>("reject_durable_operation", {
    operationId,
    expectedRunVersion,
  });
}

export async function cancelDurableOperation(
  operationId: string,
  expectedRunVersion: number,
): Promise<DurableOperationDetail> {
  return invokeDesktop<DurableOperationDetail>("cancel_durable_operation", {
    operationId,
    expectedRunVersion,
  });
}

export async function executeDurableOperation(
  operationId: string,
  expectedRunVersion: number,
): Promise<DurableOperationExecutionResult> {
  return invokeDesktop<DurableOperationExecutionResult>("execute_durable_operation", {
    operationId,
    expectedRunVersion,
  });
}

export async function listDurableAgentRuns(chatId: string): Promise<DurableAgentRun[]> {
  return invokeDesktop<DurableAgentRun[]>("list_durable_agent_runs", { chatId });
}

export async function getDurableRunMessages(runId: string): Promise<DurableTranscriptMessage[]> {
  return invokeDesktop<DurableTranscriptMessage[]>("get_durable_run_messages", { runId });
}

export async function resumeAgentRun(
  runId: string,
  expectedRunVersion: number,
  extension: LimitExtension | null = null,
): Promise<DurableResumeResult> {
  return invokeDesktop<DurableResumeResult>("resume_agent_run", {
    runId,
    expectedRunVersion,
    extension,
  });
}

export async function listDurableCommands(runId: string): Promise<DurableCommandSummary[]> {
  return invokeDesktop<DurableCommandSummary[]>("list_durable_commands", { runId });
}

export async function listPendingDurableCommands(runId: string): Promise<DurableCommandSummary[]> {
  return invokeDesktop<DurableCommandSummary[]>("list_pending_durable_commands", { runId });
}

export async function getDurableCommand(commandId: string): Promise<DurableCommandDetail> {
  return invokeDesktop<DurableCommandDetail>("get_durable_command", { commandId });
}

export async function approveDurableCommand(
  commandId: string,
  expectedRunVersion: number,
  autoPilot = false,
): Promise<DurableCommandDetail> {
  return invokeDesktop<DurableCommandDetail>("approve_durable_command", {
    commandId,
    expectedRunVersion,
    ...(autoPilot ? { autoPilot: true } : {}),
  });
}

export async function rejectDurableCommand(
  commandId: string,
  expectedRunVersion: number,
): Promise<DurableCommandDetail> {
  return invokeDesktop<DurableCommandDetail>("reject_durable_command", {
    commandId,
    expectedRunVersion,
  });
}

export async function cancelDurableCommand(
  commandId: string,
  expectedRunVersion: number,
): Promise<DurableCommandDetail> {
  return invokeDesktop<DurableCommandDetail>("cancel_durable_command", {
    commandId,
    expectedRunVersion,
  });
}

export async function executeDurableCommand(
  commandId: string,
  expectedRunVersion: number,
): Promise<DurableCommandDetail> {
  return invokeDesktop<DurableCommandDetail>("execute_durable_command", {
    commandId,
    expectedRunVersion,
  });
}

export async function acknowledgeDurableCommandUnknown(
  commandId: string,
  expectedRunVersion: number,
): Promise<DurableCommandDetail> {
  return invokeDesktop<DurableCommandDetail>("acknowledge_durable_command_unknown", {
    commandId,
    expectedRunVersion,
  });
}

export async function verifyDurableCommandUnknown(
  commandId: string,
  expectedRunVersion: number,
  outcome: DurableCommandVerificationOutcome,
  note: string | null = null,
): Promise<DurableCommandDetail> {
  return invokeDesktop<DurableCommandDetail>("verify_durable_command_unknown", {
    commandId,
    expectedRunVersion,
    outcome,
    note,
  });
}

export async function undoDurableOperation(operationId: string): Promise<DurableOperationDetail> {
  return invokeDesktop<DurableOperationDetail>("undo_durable_operation", { operationId });
}

export async function reconcileUnknownFileOperation(
  operationId: string,
  expectedRunVersion: number,
): Promise<DurableOperationExecutionResult> {
  return invokeDesktop<DurableOperationExecutionResult>("reconcile_unknown_file_operation", {
    operationId,
    expectedRunVersion,
  });
}

export async function getDurableRunTimeline(runId: string): Promise<DurableRunTimeline> {
  return invokeDesktop<DurableRunTimeline>("get_durable_run_timeline", { runId });
}

export async function listDurableAttention(projectId: string): Promise<DurableAttentionSummary[]> {
  return invokeDesktop<DurableAttentionSummary[]>("list_durable_attention", { projectId });
}

export interface ChatRunActiveError {
  runId?: string;
  runStatus?: string;
}

function readNonEmptyString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function readChatRunActiveError(error: unknown): ChatRunActiveError | null {
  if (typeof error === "string") {
    const trimmed = error.trim();
    if (!trimmed.startsWith("{")) {
      return null;
    }
    try {
      return readChatRunActiveError(JSON.parse(trimmed));
    } catch {
      return null;
    }
  }

  if (!error || typeof error !== "object") {
    return null;
  }

  const candidate = error as Record<string, unknown>;
  if (candidate.code !== "chat_run_active") {
    return null;
  }

  const runId = readNonEmptyString(candidate, "runId");
  const runStatus = readNonEmptyString(candidate, "runStatus");

  return {
    ...(runId !== undefined ? { runId } : {}),
    ...(runStatus !== undefined ? { runStatus } : {}),
  };
}
