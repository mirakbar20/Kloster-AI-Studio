import {
  AGENT_CONTROL_TOOL_DEFINITIONS,
  AGENT_EXTENSION_TOOL_DEFINITIONS,
  AGENT_TOOL_DEFINITIONS,
  CONTEXT_LIMITS,
  buildAgentSystemPrompt,
  compactDurableMessages,
  renderProjectContextSnapshot,
  type AgentModelMessage,
  type AgentModelResponse,
  type ContextBudgetMessage,
} from "@kloster/agent-core";
import type { ProviderId, SelectedModel, ToolDefinition } from "@kloster/ai-protocol";
import { buildDurableContextSnapshot } from "@/services/agent-context";
import { loadAgentExtensions, type AgentExtensions } from "@/services/agent-extensions";
import { createAgentModelCaller, providerErrorCode } from "@/services/agent-model";
import {
  acquireAgentLease,
  allocateModelRequest,
  cancelAgentRun,
  commitModelResponse,
  createDurableAgentRun,
  failModelRequest,
  getDurableAgentRun,
  suspendAgentModelRequest,
  getDurableRunMessages,
  recoverAgentRun,
  renewAgentLease,
  resumeAgentRun,
  startDurableCompletionStream,
} from "@/services/durable-agent";
import { memoryFor, readModelMemory, type ModelMemory } from "@/services/model-memory";
import {
  describeProjectRules,
  readProjectRules,
  type ProjectRules,
} from "@/services/project-rules";
import { limitExtension, loopLimitsForMode } from "@/services/run-limits";
import { toErrorMessage } from "@/services/tauri";
import type {
  CommitModelResponseInput,
  DurableAgentRun,
  DurableCommitResult,
  DurableJsonActionInput,
  DurableModelAllocation,
  DurableModelAttempt,
  DurableResponseOutcome,
  DurableResumeResult,
  DurableRunStatus,
  DurableToolCallInput,
  DurableTranscriptMessage,
  LeaseToken,
} from "@/types/durable-agent";
import type { Project } from "@/types/project";

export interface DurableAgentRunnerOptions {
  project: Project;
  chatId: string;
  goal: string;
  model: SelectedModel;
  mode?: "edit" | "agent";
  signal?: AbortSignal;
  onUpdate?: (run: DurableAgentRun) => void | Promise<void>;
  onError?: (message: string) => void | Promise<void>;
}

export interface DurableAgentRunnerResult {
  run: DurableAgentRun;
  status: "completed" | "failed" | "paused" | "cancelled";
  summary: string | null;
  error: string | null;
}

type DurableJsonInvocationKind = "plan" | "tool" | "finish";

export interface DurableClassificationContext {
  nonFinalFailures: number;
  parseFailures?: number;
}

export interface DurableModelResponseClassification {
  outcome: DurableResponseOutcome;
  toolCalls: DurableToolCallInput[] | null;
  jsonAction: DurableJsonActionInput | null;
  jsonInvocationKind: DurableJsonInvocationKind | null;
  parseError: string | null;
}

const AGENT_PROVIDER_TOOLS = [...AGENT_TOOL_DEFINITIONS, ...AGENT_CONTROL_TOOL_DEFINITIONS];
const ALLOWED_JSON_TOOLS = new Set(
  [...AGENT_TOOL_DEFINITIONS, ...AGENT_EXTENSION_TOOL_DEFINITIONS].map((tool) => tool.name),
);
export const MAX_SUPPORTED_NATIVE_TOOL_CALLS = 8;
export const MAX_PROVIDER_NATIVE_TOOL_CALLS = 32;
export const LEASE_HEARTBEAT_INTERVAL_MS = 15_000;
const LIMIT_ERROR_CODES = new Set(["step_limit_reached", "tool_limit_reached"]);
const MAX_RECOVERY_ATTEMPTS = 2;
const MAX_PLAN_STEPS = 12;
const MAX_PLAN_STEP_CHARS = 300;
const MAX_FINISH_SUMMARY_CHARS = 8_000;

function resultFor(
  run: DurableAgentRun,
  status: DurableAgentRunnerResult["status"],
  error?: string | null,
): DurableAgentRunnerResult {
  return {
    run,
    status,
    summary: run.summary,
    error: error === undefined ? run.error : error,
  };
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function preStartAbortError(): Error {
  const error = new Error("The agent run was cancelled before it started.");
  error.name = "AbortError";
  return error;
}

type DurableRunnerUpdate = (run: DurableAgentRun) => void | Promise<void>;
type DurableRunnerError = (message: string) => void | Promise<void>;

async function emitDurableUpdate(
  onUpdate: DurableRunnerUpdate | undefined,
  run: DurableAgentRun,
): Promise<void> {
  try {
    await onUpdate?.(run);
  } catch {
    // UI callback failures must not interrupt lease cleanup or native reconciliation.
  }
}

async function emitDurableError(
  onError: DurableRunnerError | undefined,
  message: string,
): Promise<void> {
  try {
    await onError?.(message);
  } catch {
    // UI callback failures must not interrupt lease cleanup or native reconciliation.
  }
}

// Interrupted runs map to failed so callers surface an explicit recoverable error.
function runnerStatusForRun(run: DurableAgentRun): DurableAgentRunnerResult["status"] {
  switch (run.status) {
    case "completed":
      return "completed";
    case "cancelled":
      return "cancelled";
    case "failed":
    case "interrupted":
      return "failed";
    default:
      return "paused";
  }
}

function isActiveRunStatus(status: DurableRunStatus): boolean {
  return (
    status === "created" ||
    status === "planning" ||
    status === "executing_model" ||
    status === "executing_tools" ||
    status === "resuming"
  );
}

function combineErrorMessages(primary: string, secondary: string | null | undefined): string {
  const extra = secondary?.trim();
  if (!extra || primary.includes(extra)) {
    return primary;
  }
  return `${primary} ${extra}`;
}

interface ReconcileDurableFailureInput {
  runId: string;
  fallbackRun: DurableAgentRun;
  token: LeaseToken | null;
  failure: unknown;
  context: string;
  onUpdate?: DurableRunnerUpdate;
  onError?: DurableRunnerError;
}

async function reconcileDurableFailure(
  input: ReconcileDurableFailureInput,
): Promise<DurableAgentRunnerResult> {
  const recoveryErrors: string[] = [];
  let actualRun: DurableAgentRun | null = null;

  try {
    const recovered = await recoverAgentRun(input.runId, input.token);
    if (recovered) {
      actualRun = recovered;
    }
  } catch (error) {
    recoveryErrors.push(toErrorMessage(error));
  }

  try {
    const fetched = await getDurableAgentRun(input.runId);
    if (fetched) {
      actualRun = fetched;
    }
  } catch (error) {
    recoveryErrors.push(toErrorMessage(error));
  }

  let message = `${input.context}: ${toErrorMessage(input.failure)}`;
  if (recoveryErrors.length > 0) {
    message += ` (recovery: ${recoveryErrors.join("; ")})`;
  }

  if (!actualRun) {
    await emitDurableError(input.onError, message);
    return resultFor(input.fallbackRun, "failed", message);
  }

  const finalMessage = combineErrorMessages(message, actualRun.error);
  await emitDurableUpdate(input.onUpdate, actualRun);
  await emitDurableError(input.onError, finalMessage);
  return resultFor(actualRun, runnerStatusForRun(actualRun), finalMessage);
}

function nonFinalOutcome(nonFinalFailures: number): DurableResponseOutcome {
  return nonFinalFailures + 1 >= MAX_RECOVERY_ATTEMPTS
    ? "native_non_final_failure"
    : "native_non_final_continuation";
}

type ParsedJsonCandidate =
  | { kind: "empty" }
  | { kind: "invalid"; error: string }
  | { kind: "object"; value: Record<string, unknown> };

function parseJsonCandidate(raw: string): ParsedJsonCandidate {
  const text = raw.trim();

  if (!text) {
    return { kind: "empty" };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch {
    return { kind: "invalid", error: "The response was not valid JSON." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { kind: "invalid", error: "The response was not a JSON object." };
  }

  return { kind: "object", value: parsed as Record<string, unknown> };
}

function jsonParseOutcome(context: DurableClassificationContext): DurableResponseOutcome {
  const failures = context.parseFailures ?? context.nonFinalFailures;
  return failures + 1 >= MAX_RECOVERY_ATTEMPTS ? "json_parse_failure" : "json_parse_continuation";
}

export function classifyDurableModelResponse(
  response: AgentModelResponse,
  context: DurableClassificationContext,
): DurableModelResponseClassification {
  const raw = response.text ?? "";
  const nativeCalls = (response.toolCalls ?? []).map((call) => ({
    id: call.id,
    name: call.name,
    arguments: call.arguments ?? {},
  }));

  if (nativeCalls.length > 0) {
    return {
      outcome: "native_tool_calls",
      toolCalls: nativeCalls,
      jsonAction: null,
      jsonInvocationKind: null,
      parseError: null,
    };
  }

  const parsedCandidate = parseJsonCandidate(raw);

  if (response.cutOff || parsedCandidate.kind === "empty") {
    return {
      outcome: nonFinalOutcome(context.nonFinalFailures),
      toolCalls: null,
      jsonAction: null,
      jsonInvocationKind: null,
      parseError: null,
    };
  }

  const candidate = parsedCandidate.kind === "object" ? parsedCandidate.value : null;
  const action = candidate && typeof candidate.action === "string" ? candidate.action : null;
  const recognizedKind: DurableJsonInvocationKind | null =
    action === "plan" || action === "tool" || action === "finish" ? action : null;

  const parseFailure = (parseError: string): DurableModelResponseClassification => ({
    outcome: jsonParseOutcome(context),
    toolCalls: null,
    jsonAction: null,
    jsonInvocationKind: recognizedKind,
    parseError,
  });

  if (parsedCandidate.kind === "invalid") {
    return parseFailure(parsedCandidate.error);
  }

  if (!candidate || !recognizedKind) {
    return parseFailure(
      candidate && "action" in candidate
        ? "The action is not supported."
        : "The JSON object has no action.",
    );
  }

  if (recognizedKind === "plan") {
    const steps = candidate.steps;

    if (
      Array.isArray(steps) &&
      steps.length >= 1 &&
      steps.length <= MAX_PLAN_STEPS &&
      steps.every(
        (step) =>
          typeof step === "string" && step.trim().length > 0 && step.length <= MAX_PLAN_STEP_CHARS,
      )
    ) {
      return {
        outcome: "json_plan_action",
        toolCalls: null,
        jsonAction: {
          action: "plan",
          planSteps: steps.map((step) => (step as string).trim()),
        },
        jsonInvocationKind: "plan",
        parseError: null,
      };
    }

    return parseFailure("The plan must contain 1-12 short step strings.");
  }

  if (recognizedKind === "tool") {
    const toolName = candidate.tool;
    const toolInput = candidate.input;

    if (typeof toolName !== "string" || !ALLOWED_JSON_TOOLS.has(toolName)) {
      return parseFailure("The requested tool is not available.");
    }

    if (toolInput === null || typeof toolInput !== "object" || Array.isArray(toolInput)) {
      return parseFailure("The tool input must be a JSON object.");
    }

    return {
      outcome: "json_tool_action",
      toolCalls: null,
      jsonAction: {
        action: "tool",
        toolName,
        toolInput: toolInput as Record<string, unknown>,
      },
      jsonInvocationKind: "tool",
      parseError: null,
    };
  }

  const summary = candidate.summary;

  if (
    typeof summary === "string" &&
    summary.trim().length > 0 &&
    summary.trim().length <= MAX_FINISH_SUMMARY_CHARS
  ) {
    return {
      outcome: "json_finish_action",
      toolCalls: null,
      jsonAction: { action: "finish", summary: summary.trim() },
      jsonInvocationKind: "finish",
      parseError: null,
    };
  }

  return parseFailure("Finish requires a non-empty summary string.");
}

function buildTranscriptMessages(
  run: DurableAgentRun,
  transcript: DurableTranscriptMessage[],
): AgentModelMessage[] {
  const messages: AgentModelMessage[] = [{ role: "user", content: run.goal }];

  for (const message of transcript) {
    if (message.resultState === "provisional") {
      continue;
    }

    if (message.role === "assistant") {
      const toolCalls = (message.toolCalls ?? []).map((call) => ({
        id: call.id,
        name: call.name,
        arguments: call.arguments ?? {},
      }));

      messages.push({
        role: "assistant",
        content: message.content,
        ...(toolCalls.length > 0 ? { toolCalls } : {}),
      });
      continue;
    }

    if (message.role === "tool") {
      messages.push({
        role: "tool",
        content: message.content,
        ...(message.toolCallId ? { toolCallId: message.toolCallId } : {}),
        ...(message.toolName ? { toolName: message.toolName } : {}),
      });
      continue;
    }

    messages.push({ role: "user", content: message.content });
  }

  return messages;
}

function toAgentModelMessages(messages: readonly ContextBudgetMessage[]): AgentModelMessage[] {
  return messages.map((message) => ({
    role: message.role as AgentModelMessage["role"],
    content: message.content,
    ...(message.toolCalls?.length
      ? {
          toolCalls: message.toolCalls.map((call) => {
            const args = call.arguments;
            return {
              id: call.id,
              name: call.name,
              arguments:
                args && typeof args === "object" && !Array.isArray(args)
                  ? (args as Record<string, unknown>)
                  : {},
            };
          }),
        }
      : {}),
    ...(typeof message.toolCallId === "string" ? { toolCallId: message.toolCallId } : {}),
    ...(typeof message.toolName === "string" ? { toolName: message.toolName } : {}),
  }));
}

function providerTools(extensions: AgentExtensions): ToolDefinition[] {
  return [...AGENT_PROVIDER_TOOLS, ...extensions.tools].map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters ?? { type: "object", properties: {} },
  }));
}

function recordedPlanBlock(run: DurableAgentRun): string | null {
  if (!run.planRecorded || !Array.isArray(run.plan)) {
    return null;
  }

  const steps = run.plan.filter(
    (step): step is string => typeof step === "string" && step.trim().length > 0,
  );
  if (steps.length === 0) {
    return null;
  }

  return `Recorded plan (informational):\n${steps.map((step) => `- ${step}`).join("\n")}`;
}

function buildDurableSystemPrompt(
  run: DurableAgentRun,
  extensions: AgentExtensions,
  rules: ProjectRules | null,
): string {
  const renderedSnapshot =
    run.contextSnapshot && run.contextSnapshot.trim()
      ? renderProjectContextSnapshot(run.contextSnapshot)
      : "";
  const tools = [...AGENT_PROVIDER_TOOLS, ...extensions.tools];
  const base = buildAgentSystemPrompt(tools, renderedSnapshot, true);
  const plan = recordedPlanBlock(run);
  const used = base.length + extensions.prompt.length + (plan?.length ?? 0);
  const maxContextChars = run.loopLimits?.maxContextChars ?? CONTEXT_LIMITS.defaultDurableChars;
  // The words around the rules need a little room as well.
  const room = Math.min(
    CONTEXT_LIMITS.maxSystemChars - used - 1_000,
    Math.floor(maxContextChars / 4),
  );
  return [base, describeProjectRules(rules, room), extensions.prompt, plan]
    .filter(Boolean)
    .join("\n\n");
}

interface DriveDurableLoopOptions {
  memory: ModelMemory;
  run: DurableAgentRun;
  leaseToken: LeaseToken;
  attempt: DurableModelAttempt;
  signal?: AbortSignal;
  onUpdate?: DurableRunnerUpdate;
  onError?: DurableRunnerError;
}

async function driveDurableLoop(
  options: DriveDurableLoopOptions,
): Promise<DurableAgentRunnerResult> {
  const target =
    options.run.provider && options.run.modelId
      ? {
          provider: options.run.provider as ProviderId,
          model: options.run.modelId,
        }
      : null;

  if (!target) {
    const error = "The durable run is missing its provider or model.";
    await emitDurableError(options.onError, error);
    return resultFor(options.run, "failed", options.run.error ?? error);
  }

  const memory = options.memory;
  let currentRun = options.run;
  let leaseToken = options.leaseToken;
  let attempt = options.attempt;

  const callerSignal = options.signal;
  const internalController = new AbortController();
  let combinedSignal = internalController.signal;
  let disposeSignal = () => {};

  if (callerSignal) {
    const linkedController = new AbortController();
    const abortFromCaller = () => linkedController.abort(callerSignal.reason);
    const abortFromInternal = () => linkedController.abort(internalController.signal.reason);
    if (callerSignal.aborted) {
      abortFromCaller();
    } else {
      callerSignal.addEventListener("abort", abortFromCaller, { once: true });
    }
    internalController.signal.addEventListener("abort", abortFromInternal, { once: true });
    combinedSignal = linkedController.signal;
    disposeSignal = () => {
      callerSignal.removeEventListener("abort", abortFromCaller);
      internalController.signal.removeEventListener("abort", abortFromInternal);
    };
  }

  const signal = combinedSignal;
  let leaseLost = false;
  let leaseLostResult: Promise<DurableAgentRunnerResult> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let heartbeatStopped = false;
  let renewalInFlight = false;

  const stopHeartbeat = () => {
    if (heartbeatStopped) {
      return;
    }
    heartbeatStopped = true;
    if (heartbeatTimer !== null) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };

  const triggerLeaseLost = (error: unknown): void => {
    if (leaseLostResult) {
      return;
    }
    leaseLost = true;
    stopHeartbeat();
    try {
      internalController.abort(error instanceof Error ? error : new Error(toErrorMessage(error)));
    } catch {
      // Ignore abort listener failures; lease loss is still recorded.
    }
    leaseLostResult = reconcileDurableFailure({
      runId: currentRun.id,
      fallbackRun: currentRun,
      token: leaseToken,
      failure: error,
      context: "The agent run lease was lost",
      onUpdate: options.onUpdate,
      onError: options.onError,
    });
  };

  const resolveLeaseLost = async (): Promise<DurableAgentRunnerResult> => {
    if (!leaseLostResult) {
      triggerLeaseLost(new Error("The agent run lease was lost."));
    }
    if (!leaseLostResult) {
      return resultFor(currentRun, "failed", "The agent run lease was lost.");
    }
    const result = await leaseLostResult;
    currentRun = result.run;
    return result;
  };

  const renewHeartbeat = async (): Promise<void> => {
    if (heartbeatStopped || leaseLost || renewalInFlight) {
      return;
    }
    renewalInFlight = true;
    const tokenSnapshot = leaseToken;
    try {
      const renewed = await renewAgentLease(tokenSnapshot);
      if (heartbeatStopped || leaseLost) {
        return;
      }
      if (!renewed) {
        throw new Error("Lease renewal returned no token.");
      }
      if (
        renewed.leaseOwner === leaseToken.leaseOwner &&
        renewed.leaseEpoch === leaseToken.leaseEpoch &&
        renewed.runVersion >= leaseToken.runVersion
      ) {
        leaseToken = renewed;
      }
    } catch (error) {
      if (!heartbeatStopped && !leaseLost) {
        triggerLeaseLost(error);
      }
    } finally {
      renewalInFlight = false;
    }
  };

  const startHeartbeat = () => {
    if (heartbeatStopped || heartbeatTimer !== null) {
      return;
    }
    heartbeatTimer = setInterval(() => {
      void renewHeartbeat();
    }, LEASE_HEARTBEAT_INTERVAL_MS);
  };

  const reconcileAfterError = async (
    failure: unknown,
    context: string,
  ): Promise<DurableAgentRunnerResult> => {
    stopHeartbeat();
    const result = await reconcileDurableFailure({
      runId: currentRun.id,
      fallbackRun: currentRun,
      token: leaseToken,
      failure,
      context,
      onUpdate: options.onUpdate,
      onError: options.onError,
    });
    currentRun = result.run;
    return result;
  };

  const pauseAtLimit = async (limitError: unknown): Promise<DurableAgentRunnerResult> => {
    stopHeartbeat();
    try {
      const paused = await getDurableAgentRun(currentRun.id);
      if (paused?.status === "interrupted") {
        currentRun = paused;
        await emitDurableUpdate(options.onUpdate, paused);
        return resultFor(paused, "paused", null);
      }
    } catch (error) {
      return reconcileAfterError(error, "Could not load the paused agent run");
    }
    return reconcileAfterError(limitError, "Could not allocate the next model request");
  };

  const finalizeCancellationResult = async (
    run: DurableAgentRun,
    uncertainMessage: string | null,
  ): Promise<DurableAgentRunnerResult> => {
    switch (run.status) {
      case "completed":
        return resultFor(run, "completed");
      case "cancelled":
        return resultFor(run, "cancelled");
      case "failed": {
        const error = combineErrorMessages(
          uncertainMessage ?? "The durable agent run failed.",
          run.error,
        );
        await emitDurableError(options.onError, error);
        return resultFor(run, "failed", error);
      }
      case "interrupted": {
        const error = combineErrorMessages(
          uncertainMessage ?? "The durable agent run was interrupted.",
          run.error,
        );
        await emitDurableError(options.onError, error);
        return resultFor(run, "failed", error);
      }
      default: {
        if (!uncertainMessage) {
          return resultFor(run, "paused");
        }
        const error = combineErrorMessages(uncertainMessage, run.error);
        await emitDurableError(options.onError, error);
        return resultFor(run, "paused", error);
      }
    }
  };

  const cancelNativeRun = async (): Promise<DurableAgentRunnerResult> => {
    stopHeartbeat();
    try {
      internalController.abort();
    } catch {
      // Ignore abort listener failures; cancellation reconciliation still proceeds.
    }

    const expectedRunVersion = Math.max(currentRun.runVersion, leaseToken.runVersion);
    let nativeRun: DurableAgentRun | null = null;
    let cancelError: unknown = null;

    try {
      const cancelled = await cancelAgentRun(currentRun.id, expectedRunVersion);
      if (cancelled) {
        nativeRun = cancelled;
      } else {
        cancelError = new Error("Native cancellation returned no run state.");
      }
    } catch (error) {
      cancelError = error;
    }

    if (!cancelError && nativeRun) {
      currentRun = nativeRun;
      await emitDurableUpdate(options.onUpdate, nativeRun);
      return finalizeCancellationResult(nativeRun, null);
    }

    const reconciliationErrors: string[] = [];
    try {
      const fetched = await getDurableAgentRun(currentRun.id);
      if (fetched) {
        nativeRun = fetched;
      }
    } catch (error) {
      reconciliationErrors.push(toErrorMessage(error));
    }

    if (!nativeRun) {
      try {
        const recovered = await recoverAgentRun(currentRun.id, leaseToken);
        if (recovered) {
          nativeRun = recovered;
        }
      } catch (error) {
        reconciliationErrors.push(toErrorMessage(error));
      }
    } else if (isActiveRunStatus(nativeRun.status)) {
      try {
        const recovered = await recoverAgentRun(currentRun.id, leaseToken);
        if (recovered) {
          nativeRun = recovered;
        }
      } catch (error) {
        reconciliationErrors.push(toErrorMessage(error));
      }
    }

    let message =
      "The model request was cancelled, but native cancellation did not complete " +
      `(${toErrorMessage(cancelError)}).`;
    if (reconciliationErrors.length > 0) {
      message += ` (reconciliation: ${reconciliationErrors.join("; ")})`;
    }

    if (!nativeRun) {
      await emitDurableError(options.onError, message);
      return resultFor(currentRun, "failed", message);
    }

    currentRun = nativeRun;
    await emitDurableUpdate(options.onUpdate, nativeRun);
    return finalizeCancellationResult(nativeRun, message);
  };

  try {
    startHeartbeat();

    while (true) {
      if (leaseLost) {
        return await resolveLeaseLost();
      }
      if (signal.aborted) {
        return await cancelNativeRun();
      }

      let transcript: DurableTranscriptMessage[];
      try {
        transcript = await getDurableRunMessages(currentRun.id);
      } catch (error) {
        if (leaseLost) {
          return await resolveLeaseLost();
        }
        if (signal.aborted) {
          return await cancelNativeRun();
        }
        return await reconcileAfterError(error, "Could not load the durable transcript");
      }

      if (leaseLost) {
        return await resolveLeaseLost();
      }
      if (signal.aborted) {
        return await cancelNativeRun();
      }

      let extensions: AgentExtensions;
      let rules: ProjectRules | null;
      try {
        [extensions, rules] = await Promise.all([
          loadAgentExtensions(),
          readProjectRules(currentRun.projectId),
        ]);
      } catch (error) {
        if (leaseLost) {
          return await resolveLeaseLost();
        }
        return await reconcileAfterError(
          error,
          "Could not read the project rules, the MCP servers, and the skills",
        );
      }

      if (leaseLost) {
        return await resolveLeaseLost();
      }
      if (signal.aborted) {
        return await cancelNativeRun();
      }

      let systemInstructions: string;
      try {
        systemInstructions = buildDurableSystemPrompt(currentRun, extensions, rules);
      } catch (error) {
        return await reconcileAfterError(error, "Could not render the durable context snapshot");
      }

      const compacted = compactDurableMessages({
        messages: buildTranscriptMessages(currentRun, transcript),
        systemInstructions,
        tools: providerTools(extensions),
        maxContextChars:
          currentRun.loopLimits?.maxContextChars ?? CONTEXT_LIMITS.defaultDurableChars,
      });

      if (!compacted.ok) {
        stopHeartbeat();
        const message =
          compacted.message || "The durable model context exceeds the configured character budget.";
        try {
          const failedRun = await failModelRequest(
            leaseToken,
            attempt.id,
            message,
            "context_budget_exceeded",
          );
          currentRun = failedRun;
          await emitDurableUpdate(options.onUpdate, failedRun);
          await emitDurableError(options.onError, message);
          return resultFor(failedRun, "failed", failedRun.error ?? message);
        } catch (error) {
          if (leaseLost) {
            return await resolveLeaseLost();
          }
          return await reconcileAfterError(
            error,
            `The model context exceeded its budget (${message}) and could not be failed`,
          );
        }
      }

      const messages = toAgentModelMessages(compacted.messages);
      const callModel = createAgentModelCaller({
        provider: target.provider,
        model: target.model,
        systemInstructions,
        fallbackSystemInstructions: systemInstructions,
        tools: providerTools(extensions),
        settings: {
          maxTokens: memory.answerTokens,
          reasoning: currentRun.modelSettings?.reasoning,
        },
        allowToolFallback: false,
        startStream: (request, onEvent) =>
          startDurableCompletionStream(
            request,
            { runId: currentRun.id, attemptId: attempt.id, token: leaseToken },
            onEvent,
          ),
      });
      let response: AgentModelResponse;

      try {
        response = await callModel(messages, signal);
      } catch (error) {
        if (leaseLost) {
          return await resolveLeaseLost();
        }
        if (signal.aborted || isAbortError(error)) {
          return await cancelNativeRun();
        }

        const message = toErrorMessage(error);
        stopHeartbeat();
        let failedRun: DurableAgentRun;

        if (providerErrorCode(error) === "context_budget_exceeded") {
          try {
            const actual = await getDurableAgentRun(currentRun.id);
            if (actual) {
              currentRun = actual;
              await emitDurableUpdate(options.onUpdate, actual);
            }
            await emitDurableError(options.onError, message);
            return resultFor(
              currentRun,
              actual ? runnerStatusForRun(actual) : "failed",
              currentRun.error ?? message,
            );
          } catch (recoveryError) {
            return await reconcileAfterError(
              recoveryError,
              `The model request exceeded its context budget (${message}) and could not be reconciled`,
            );
          }
        }

        if (providerErrorCode(error) === "provider_timeout") {
          try {
            const recovered = await recoverAgentRun(currentRun.id, leaseToken);
            if (recovered) {
              currentRun = recovered;
            }
            const actual = recovered ?? (await getDurableAgentRun(currentRun.id));
            if (actual) {
              currentRun = actual;
              await emitDurableUpdate(options.onUpdate, actual);
            }
            await emitDurableError(options.onError, message);
            return resultFor(
              currentRun,
              runnerStatusForRun(currentRun),
              currentRun.error ?? message,
            );
          } catch (recoveryError) {
            return reconcileAfterError(
              recoveryError,
              `The model request timed out (${message}) and could not be reconciled`,
            );
          }
        }

        try {
          failedRun = await suspendAgentModelRequest(
            leaseToken,
            attempt.id,
            message,
            providerErrorCode(error) ?? "provider_request_failed",
          );
        } catch (suspendError) {
          if (leaseLost) {
            return await resolveLeaseLost();
          }
          return await reconcileAfterError(
            suspendError,
            `The model request failed (${message}) and could not be suspended`,
          );
        }

        currentRun = failedRun;
        await emitDurableUpdate(options.onUpdate, failedRun);
        await emitDurableError(options.onError, message);
        return resultFor(failedRun, "failed", failedRun.error ?? message);
      }

      if (leaseLost) {
        return await resolveLeaseLost();
      }
      if (signal.aborted) {
        return await cancelNativeRun();
      }

      const classification = classifyDurableModelResponse(response, {
        nonFinalFailures: currentRun.nonFinalFailures,
        parseFailures: currentRun.parseFailures,
      });
      const commitInput: CommitModelResponseInput = {
        token: leaseToken,
        modelRequestId: attempt.id,
        responseOutcome: classification.outcome,
        responseExcerpt: response.text ?? "",
        toolCalls: classification.toolCalls ?? [],
        jsonAction: classification.jsonAction,
        jsonInvocationKind: classification.jsonInvocationKind,
        parseError: classification.parseError,
        cutOff: response.cutOff ?? false,
      };

      let committed: DurableCommitResult;
      try {
        committed = await commitModelResponse(commitInput);
      } catch (error) {
        if (leaseLost) {
          return await resolveLeaseLost();
        }
        return await reconcileAfterError(error, "Could not commit the model response");
      }

      currentRun = committed.run;
      if (committed.leaseToken) {
        leaseToken = committed.leaseToken;
      }

      if (leaseLost) {
        return await resolveLeaseLost();
      }

      const nextLeaseToken = committed.leaseToken;
      const continuingStatus =
        currentRun.status === "executing_tools" || currentRun.status === "executing_model";
      const continues = nextLeaseToken !== null && continuingStatus;

      if (!continues) {
        stopHeartbeat();
      }

      await emitDurableUpdate(options.onUpdate, currentRun);

      if (currentRun.status === "completed") {
        return resultFor(currentRun, "completed");
      }

      if (currentRun.status === "failed") {
        const error = currentRun.error ?? "The durable agent run failed.";
        await emitDurableError(options.onError, error);
        return resultFor(currentRun, "failed", error);
      }

      if (currentRun.status === "cancelled") {
        return resultFor(currentRun, "cancelled");
      }

      if (!nextLeaseToken || !continuingStatus) {
        return resultFor(currentRun, "paused");
      }

      if (leaseLost) {
        return await resolveLeaseLost();
      }
      if (signal.aborted) {
        return await cancelNativeRun();
      }

      let allocation: DurableModelAllocation;
      try {
        allocation = await allocateModelRequest(nextLeaseToken);
      } catch (error) {
        if (leaseLost) {
          return await resolveLeaseLost();
        }
        if (signal.aborted) {
          return await cancelNativeRun();
        }
        if (LIMIT_ERROR_CODES.has(providerErrorCode(error) ?? "")) {
          return await pauseAtLimit(error);
        }
        return await reconcileAfterError(error, "Could not allocate the next model request");
      }

      leaseToken = allocation.leaseToken;
      attempt = allocation.attempt;

      if (leaseLost) {
        return await resolveLeaseLost();
      }
      if (signal.aborted) {
        return await cancelNativeRun();
      }
    }
  } finally {
    stopHeartbeat();
    disposeSignal();
  }
}

export async function runDurableProjectAgent(
  options: DurableAgentRunnerOptions,
): Promise<DurableAgentRunnerResult> {
  if (options.signal?.aborted) {
    throw preStartAbortError();
  }
  const mode = options.mode ?? "agent";
  const [projectContext, memory] = await Promise.all([
    buildDurableContextSnapshot(options.project.id),
    readModelMemory(options.model.provider, options.model.model),
  ]);
  if (options.signal?.aborted) {
    throw preStartAbortError();
  }
  const run = await createDurableAgentRun({
    chatId: options.chatId,
    goal: options.goal,
    mode,
    provider: options.model.provider,
    modelId: options.model.model,
    modelSettings: { maxTokens: memory.answerTokens, reasoning: options.model.reasoning },
    loopLimits: loopLimitsForMode(mode, memory.contextChars),
    contextSnapshot: projectContext,
  });

  await emitDurableUpdate(options.onUpdate, run);

  const acquired = await acquireAgentLease(run.id, run.runVersion);
  let allocation: DurableModelAllocation;

  try {
    allocation = await allocateModelRequest(acquired);
  } catch (error) {
    return reconcileDurableFailure({
      runId: run.id,
      fallbackRun: run,
      token: acquired,
      failure: error,
      context: "Could not allocate the initial model request",
      onUpdate: options.onUpdate,
      onError: options.onError,
    });
  }

  return driveDurableLoop({
    memory,
    run,
    leaseToken: allocation.leaseToken,
    attempt: allocation.attempt,
    signal: options.signal,
    onUpdate: options.onUpdate,
    onError: options.onError,
  });
}

/** Continues a stopped run. A run that used up its limits may go on for one more allowance. */
export async function resumeDurableProjectAgent(
  stopped: DurableAgentRun,
  signal?: AbortSignal,
  onUpdate?: DurableRunnerUpdate,
  onError?: DurableRunnerError,
): Promise<DurableAgentRunnerResult> {
  const runId = stopped.id;
  const memory = stopped.modelId
    ? await readModelMemory(stopped.provider as ProviderId, stopped.modelId)
    : memoryFor(null);
  let resumed: DurableResumeResult;

  try {
    resumed = await resumeAgentRun(runId, stopped.runVersion, limitExtension(stopped));
  } catch (error) {
    const recoveryErrors: string[] = [];
    let actualRun: DurableAgentRun | null = null;

    try {
      const recovered = await recoverAgentRun(runId, null);
      if (recovered) {
        actualRun = recovered;
      }
    } catch (recoverError) {
      recoveryErrors.push(toErrorMessage(recoverError));
    }

    try {
      const fetched = await getDurableAgentRun(runId);
      if (fetched) {
        actualRun = fetched;
      }
    } catch (getError) {
      recoveryErrors.push(toErrorMessage(getError));
    }

    let message = `Could not resume the durable agent run: ${toErrorMessage(error)}`;
    if (recoveryErrors.length > 0) {
      message += ` (recovery: ${recoveryErrors.join("; ")})`;
    }

    if (!actualRun) {
      await emitDurableError(onError, message);
      throw error;
    }

    const finalMessage = combineErrorMessages(message, actualRun.error);
    await emitDurableUpdate(onUpdate, actualRun);
    await emitDurableError(onError, finalMessage);
    return resultFor(actualRun, runnerStatusForRun(actualRun), finalMessage);
  }

  return driveDurableLoop({
    memory,
    run: resumed.run,
    leaseToken: resumed.leaseToken,
    attempt: resumed.attempt,
    signal,
    onUpdate,
    onError,
  });
}
