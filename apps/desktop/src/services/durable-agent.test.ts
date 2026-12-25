import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireAgentLease,
  acknowledgeDurableCommandUnknown,
  allocateModelRequest,
  approveDurableCommand,
  approveDurableOperation,
  buildProjectContextSnapshot,
  cancelAgentRun,
  cancelDurableCommand,
  cancelDurableOperation,
  commitModelResponse,
  consumeDurableToolCall,
  createDurableAgentRun,
  executeDurableCommand,
  executeDurableOperation,
  failModelRequest,
  getDurableAgentRun,
  getDurableCommand,
  getDurableOperation,
  getDurableRunMessages,
  getDurableRunTimeline,
  listDurableAgentRuns,
  listDurableAttention,
  listDurableCommands,
  listDurableOperations,
  listPendingDurableCommands,
  listPendingDurableOperations,
  readChatRunActiveError,
  reconcileUnknownFileOperation,
  recoverAgentRun,
  refreshDurableRunContext,
  rejectDurableCommand,
  rejectDurableOperation,
  releaseAgentLease,
  renewAgentLease,
  resumeAgentRun,
  startDurableCompletionStream,
  verifyDurableCommandUnknown,
} from "@/services/durable-agent";
import type { CreateDurableAgentRunInput, LeaseToken } from "@/types/durable-agent";
import type { StreamRequest } from "@kloster/ai-protocol";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  channels: [] as Array<{ onmessage?: (event: unknown) => void }>,
}));

vi.mock("@tauri-apps/api/core", () => {
  class Channel<T> {
    id = 1;
    onmessage?: (event: T) => void;

    constructor(handler?: (event: T) => void) {
      if (handler) {
        this.onmessage = handler;
      }
      mocks.channels.push(this as { onmessage?: (event: unknown) => void });
    }
  }

  return { invoke: mocks.invoke, Channel };
});

function setDesktopRuntime(enabled: boolean) {
  if (enabled) {
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      configurable: true,
      value: {},
    });
  } else {
    Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
  }
}

const token: LeaseToken = {
  runId: "run-1",
  leaseOwner: "worker-1",
  leaseEpoch: 1,
  runVersion: 1,
  leaseExpiresAt: 123456,
};

const input: CreateDurableAgentRunInput = {
  chatId: "chat-1",
  goal: "Inspect the project",
  mode: "agent",
  provider: "openai-compatible",
  modelId: "model-1",
  modelSettings: { maxTokens: 1024 },
  loopLimits: {
    maxSteps: 6,
    maxContextChars: 60_000,
    maxToolCalls: 8,
    toolTimeoutMs: 30_000,
    maxDuplicateToolCalls: 1,
    requirePlan: true,
  },
  contextSnapshot: "snapshot",
  initialWorkspaceFingerprint: "reported",
};

describe("durable agent services", () => {
  beforeEach(() => {
    setDesktopRuntime(true);
    mocks.invoke.mockReset();
    mocks.invoke.mockResolvedValue(undefined);
    mocks.channels.length = 0;
  });

  it("invokes native project snapshot and context refresh commands", async () => {
    await buildProjectContextSnapshot("project-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("build_project_context_snapshot", {
      projectId: "project-1",
    });

    await refreshDurableRunContext("run-1", 4, "resume");
    expect(mocks.invoke).toHaveBeenLastCalledWith("refresh_durable_run_context", {
      runId: "run-1",
      expectedRunVersion: 4,
      reason: "resume",
    });

    await refreshDurableRunContext("run-1", 4);
    expect(mocks.invoke).toHaveBeenLastCalledWith("refresh_durable_run_context", {
      runId: "run-1",
      expectedRunVersion: 4,
      reason: null,
    });
  });

  it("streams durable completions through a channel and cancels by request id", async () => {
    mocks.invoke.mockResolvedValueOnce(undefined);
    const events: unknown[] = [];
    const request = {
      provider: "openai",
      model: "gpt-test",
      messages: [{ role: "user", content: "Inspect" }],
      systemInstructions: "Inspect first.",
      settings: { maxTokens: 1024 },
    } as StreamRequest;

    const handle = startDurableCompletionStream(
      request,
      {
        runId: "run-1",
        attemptId: "attempt-1",
        token,
      },
      (event) => events.push(event),
    );

    expect(handle.requestId).toEqual(expect.any(String));
    expect(mocks.channels).toHaveLength(1);
    const channel = mocks.channels[0];
    expect(mocks.invoke).toHaveBeenCalledWith("stream_durable_completion", {
      requestId: handle.requestId,
      runId: "run-1",
      attemptId: "attempt-1",
      token,
      request,
      onEvent: channel,
    });
    expect(channel.onmessage).toEqual(expect.any(Function));

    channel.onmessage?.({ type: "text_delta", text: "Hi" });
    expect(events).toEqual([{ type: "text_delta", text: "Hi" }]);

    await handle.started;
    mocks.invoke.mockResolvedValueOnce(true);
    await expect(handle.cancel()).resolves.toBe(true);
    expect(mocks.invoke).toHaveBeenLastCalledWith("cancel_stream", {
      requestId: handle.requestId,
    });
  });

  it("invokes durable run creation and reads", async () => {
    await createDurableAgentRun(input);
    expect(mocks.invoke).toHaveBeenLastCalledWith("create_durable_agent_run", { input });

    await getDurableAgentRun("run-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("get_durable_agent_run", { runId: "run-1" });

    await cancelAgentRun("run-1", 11);
    expect(mocks.invoke).toHaveBeenLastCalledWith("cancel_agent_run", {
      runId: "run-1",
      expectedRunVersion: 11,
    });

    await recoverAgentRun("run-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("recover_agent_run", {
      runId: "run-1",
      token: null,
    });

    await recoverAgentRun("run-1", token);
    expect(mocks.invoke).toHaveBeenLastCalledWith("recover_agent_run", {
      runId: "run-1",
      token,
    });
  });

  it("invokes lease and attempt commands", async () => {
    await acquireAgentLease("run-1", 0);
    expect(mocks.invoke).toHaveBeenLastCalledWith("acquire_agent_lease", {
      runId: "run-1",
      expectedRunVersion: 0,
    });

    await renewAgentLease(token);
    expect(mocks.invoke).toHaveBeenLastCalledWith("renew_agent_lease", { token });

    await releaseAgentLease(token);
    expect(mocks.invoke).toHaveBeenLastCalledWith("release_agent_lease", { token });

    await allocateModelRequest(token, "attempt-0");
    expect(mocks.invoke).toHaveBeenLastCalledWith("allocate_model_request", {
      token,
      retryOfAttemptId: "attempt-0",
    });
  });

  it("invokes checkpoint, tool-budget, and failure commands", async () => {
    const commitInput = {
      token,
      modelRequestId: "attempt-1",
      responseOutcome: "json_finish_action" as const,
      responseExcerpt: '{"action":"finish","summary":"Done"}',
      jsonAction: { action: "finish" as const, summary: "Done" },
      jsonInvocationKind: "finish" as const,
    };
    await commitModelResponse(commitInput);
    expect(mocks.invoke).toHaveBeenLastCalledWith("commit_model_response", { input: commitInput });

    await consumeDurableToolCall(token, "attempt-1", "call-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("consume_durable_tool_call", {
      token,
      modelRequestId: "attempt-1",
      toolCallId: "call-1",
    });

    await failModelRequest(token, "attempt-1", "Provider failed", "provider_error");
    expect(mocks.invoke).toHaveBeenLastCalledWith("fail_model_request", {
      token,
      modelRequestId: "attempt-1",
      errorCode: "provider_error",
      errorMessage: "Provider failed",
    });
  });
  it("invokes durable operation lifecycle commands", async () => {
    await listDurableOperations("run-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_durable_operations", {
      runId: "run-1",
    });

    await listPendingDurableOperations("run-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_pending_durable_operations", {
      runId: "run-1",
    });

    await getDurableOperation("op-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("get_durable_operation", {
      operationId: "op-1",
    });

    await approveDurableOperation("op-1", 3);
    expect(mocks.invoke).toHaveBeenLastCalledWith("approve_durable_operation", {
      operationId: "op-1",
      expectedRunVersion: 3,
    });

    await rejectDurableOperation("op-1", 3);
    expect(mocks.invoke).toHaveBeenLastCalledWith("reject_durable_operation", {
      operationId: "op-1",
      expectedRunVersion: 3,
    });

    await cancelDurableOperation("op-1", 3);
    expect(mocks.invoke).toHaveBeenLastCalledWith("cancel_durable_operation", {
      operationId: "op-1",
      expectedRunVersion: 3,
    });

    await executeDurableOperation("op-1", 4);
    expect(mocks.invoke).toHaveBeenLastCalledWith("execute_durable_operation", {
      operationId: "op-1",
      expectedRunVersion: 4,
    });
  });

  it("invokes durable run listing, transcript, and resume commands", async () => {
    await listDurableAgentRuns("chat-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_durable_agent_runs", {
      chatId: "chat-1",
    });

    await getDurableRunMessages("run-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("get_durable_run_messages", {
      runId: "run-1",
    });

    await resumeAgentRun("run-1", 4);
    expect(mocks.invoke).toHaveBeenLastCalledWith("resume_agent_run", {
      runId: "run-1",
      expectedRunVersion: 4,
      extension: null,
    });

    const extension = { additionalSteps: 25, additionalToolCalls: 100 };
    await resumeAgentRun("run-1", 4, extension);
    expect(mocks.invoke).toHaveBeenLastCalledWith("resume_agent_run", {
      runId: "run-1",
      expectedRunVersion: 4,
      extension,
    });
  });

  it("invokes durable command lifecycle commands", async () => {
    await listDurableCommands("run-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_durable_commands", {
      runId: "run-1",
    });

    await listPendingDurableCommands("run-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_pending_durable_commands", {
      runId: "run-1",
    });

    await getDurableCommand("command-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("get_durable_command", {
      commandId: "command-1",
    });

    await approveDurableCommand("command-1", 5);
    expect(mocks.invoke).toHaveBeenLastCalledWith("approve_durable_command", {
      commandId: "command-1",
      expectedRunVersion: 5,
    });

    await approveDurableCommand("command-1", 5, true);
    expect(mocks.invoke).toHaveBeenLastCalledWith("approve_durable_command", {
      commandId: "command-1",
      expectedRunVersion: 5,
      autoPilot: true,
    });

    await rejectDurableCommand("command-1", 5);
    expect(mocks.invoke).toHaveBeenLastCalledWith("reject_durable_command", {
      commandId: "command-1",
      expectedRunVersion: 5,
    });

    await cancelDurableCommand("command-1", 6);
    expect(mocks.invoke).toHaveBeenLastCalledWith("cancel_durable_command", {
      commandId: "command-1",
      expectedRunVersion: 6,
    });

    await executeDurableCommand("command-1", 6);
    expect(mocks.invoke).toHaveBeenLastCalledWith("execute_durable_command", {
      commandId: "command-1",
      expectedRunVersion: 6,
    });

    await acknowledgeDurableCommandUnknown("command-1", 7);
    expect(mocks.invoke).toHaveBeenLastCalledWith("acknowledge_durable_command_unknown", {
      commandId: "command-1",
      expectedRunVersion: 7,
    });

    await verifyDurableCommandUnknown("command-1", 8, "unresolved", null);
    expect(mocks.invoke).toHaveBeenLastCalledWith("verify_durable_command_unknown", {
      commandId: "command-1",
      expectedRunVersion: 8,
      outcome: "unresolved",
      note: null,
    });

    await verifyDurableCommandUnknown("command-1", 9, "completed", "checked");
    expect(mocks.invoke).toHaveBeenLastCalledWith("verify_durable_command_unknown", {
      commandId: "command-1",
      expectedRunVersion: 9,
      outcome: "completed",
      note: "checked",
    });
  });

  it("invokes unknown file operation reconciliation", async () => {
    await reconcileUnknownFileOperation("op-1", 10);
    expect(mocks.invoke).toHaveBeenLastCalledWith("reconcile_unknown_file_operation", {
      operationId: "op-1",
      expectedRunVersion: 10,
    });
  });

  it("invokes durable run timeline and project attention reads", async () => {
    await getDurableRunTimeline("run-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("get_durable_run_timeline", {
      runId: "run-1",
    });

    await listDurableAttention("project-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_durable_attention", {
      projectId: "project-1",
    });
  });

  it("returns extended timeline completion and verification payloads unchanged", async () => {
    const timeline = {
      run: { id: "run-1", chatId: "chat-1" },
      completion: {
        kind: "partially_verified",
        staleReasons: ["workspace_changed"],
      },
      verification: {
        status: "stale",
        receipts: [],
        currentReceipt: null,
        staleReasons: ["workspace_changed"],
      },
    };
    mocks.invoke.mockResolvedValueOnce(timeline);

    await expect(getDurableRunTimeline("run-1")).resolves.toBe(timeline);
    expect(mocks.invoke).toHaveBeenLastCalledWith("get_durable_run_timeline", {
      runId: "run-1",
    });
  });

  it("reads chat_run_active admission errors with optional run metadata", () => {
    expect(
      readChatRunActiveError({
        code: "chat_run_active",
        message: "A run is already active for this chat.",
        runId: "run-1",
        runStatus: "executing_model",
      }),
    ).toEqual({ runId: "run-1", runStatus: "executing_model" });

    expect(readChatRunActiveError({ code: "chat_run_active" })).toEqual({});
    expect(readChatRunActiveError({ code: "chat_run_active", runId: "", runStatus: 4 })).toEqual(
      {},
    );
    expect(readChatRunActiveError('{"code":"chat_run_active","runId":"run-2"}')).toEqual({
      runId: "run-2",
    });
    expect(readChatRunActiveError({ code: "other_error", runId: "run-1" })).toBeNull();
    expect(readChatRunActiveError("chat_run_active")).toBeNull();
    expect(readChatRunActiveError(new Error("boom"))).toBeNull();
    expect(readChatRunActiveError(null)).toBeNull();
  });
});
