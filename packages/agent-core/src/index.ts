import agentManifest from "./agent-manifest.json";

export type AgentStepKind = "plan" | "tool" | "finish" | "error";
export type AgentStepStatus = "info" | "ok" | "error";

export interface AgentToolDefinition {
  name: string;
  description: string;
  parameters?: Record<string, unknown>;
}

export const AGENT_MANIFEST = agentManifest;
export const AGENT_TOOL_DEFINITIONS = agentManifest.tools as unknown as AgentToolDefinition[];
export const AGENT_CONTROL_TOOL_DEFINITIONS =
  agentManifest.controlTools as unknown as AgentToolDefinition[];
/** Offered only while the user has MCP servers or skills turned on. */
export const AGENT_EXTENSION_TOOL_DEFINITIONS =
  agentManifest.extensionTools as unknown as AgentToolDefinition[];
export const AGENT_TOOL_DEFS_HASH = agentManifest.toolDefsHash;
export const AGENT_PROMPT_HASH = agentManifest.promptHash;
export const AGENT_PROMPT_VERSION = agentManifest.promptVersion;
export const PLAN_TOOL_NAME = agentManifest.planToolName;
export const FINISH_TOOL_NAME = agentManifest.finishToolName;

export interface AgentToolPending {
  kind: "staged_change" | "command";
  id: string;
}

export interface AgentToolResult {
  ok: boolean;
  content: string;
  error?: string;
  errorCode?: string;
  pending?: AgentToolPending;
}

export interface AgentModelToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AgentModelResponse {
  text: string;
  toolCalls?: AgentModelToolCall[];
  responseId?: string;
  /** The answer stopped at its length limit, so it is not finished. */
  cutOff?: boolean;
}

export interface AgentModelMessage {
  role: "user" | "assistant" | "tool";
  content: string;
  toolCalls?: AgentModelToolCall[];
  toolCallId?: string;
  toolName?: string;
}
export interface AgentLoopEvent {
  index: number;
  kind: AgentStepKind;
  title: string;
  detail?: string;
  status: AgentStepStatus;
}

export interface AgentLoopOptions {
  goal: string;
  projectContext: string;
  tools: AgentToolDefinition[];
  callModel: (
    messages: AgentModelMessage[],
    signal: AbortSignal,
  ) => Promise<string | AgentModelResponse>;
  executeTool: (
    name: string,
    input: Record<string, unknown>,
    signal: AbortSignal,
  ) => Promise<AgentToolResult>;
  onEvent: (event: AgentLoopEvent) => Promise<void> | void;
  cleanupPending?: (pending: AgentToolPending) => Promise<void> | void;
  precommittedResults?: ReadonlyArray<PrecommittedToolResult>;
  signal: AbortSignal;
  nativeTools?: boolean;
  maxSteps?: number;
  maxContextChars?: number;
  maxToolCalls?: number;
  toolTimeoutMs?: number;
  maxDuplicateToolCalls?: number;
  requirePlan?: boolean;
}

export type PrecommittedToolResult =
  | {
      kind: "native";
      responseId: string;
      toolCallId: string;
      toolName: string;
      result: AgentToolResult;
    }
  | {
      kind: "json";
      responseId: string;
      toolName: string;
      toolInput: Record<string, unknown>;
      result: AgentToolResult;
    };

export type AgentAction =
  | { action: "plan"; steps: string[] }
  | { action: "tool"; tool: string; input: Record<string, unknown> }
  | { action: "finish"; summary: string };

export interface AgentLoopResult {
  status: "completed" | "cancelled" | "failed";
  summary?: string;
  error?: string;
  errorCode?: string;
  steps: AgentLoopEvent[];
}

const MAX_TOOL_RESULT_CHARS = 12_000;
const DEFAULT_TOOL_TIMEOUT_MS = 30_000;
const MIN_TOOL_TIMEOUT_MS = 10;
const MAX_TOOL_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_TOOL_CALLS = 20;
const MAX_TOOL_CALLS_LIMIT = 64;
const DEFAULT_MAX_DUPLICATE_TOOL_CALLS = 1;
const MAX_DUPLICATE_TOOL_CALLS_LIMIT = 5;
const MAX_RECOVERY_ATTEMPTS = 2;

const MUTATING_TOOLS = new Set<string>(agentManifest.mutatingToolNames);

const AGENT_PROMPT = agentManifest.prompt as {
  common: string[];
  nativeInstructions: string[];
  jsonInstructions: string[];
  toolListFormat: string;
  projectContextHeader: string;
};

function isMutatingTool(name: string): boolean {
  return MUTATING_TOOLS.has(name);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function cancelledToolResult(): AgentToolResult {
  return {
    ok: false,
    content: "",
    error: "The tool call was cancelled.",
    errorCode: "cancelled",
  };
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableValue);
  }

  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = stableValue((value as Record<string, unknown>)[key]);
        return result;
      }, {});
  }

  return value;
}

function stableStringify(value: unknown): string {
  try {
    return JSON.stringify(stableValue(value)) ?? String(value);
  } catch {
    return String(value);
  }
}

export function canonicalAgentToolDefsJson(): string {
  const providerTools = [...AGENT_TOOL_DEFINITIONS, ...AGENT_CONTROL_TOOL_DEFINITIONS].map(
    (tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters ?? {},
    }),
  );

  return stableStringify({
    manifestVersion: agentManifest.manifestVersion,
    tools: providerTools,
  });
}

export function canonicalAgentPromptJson(): string {
  return stableStringify(AGENT_PROMPT);
}

export function buildAgentSystemPrompt(
  tools: AgentToolDefinition[],
  projectContext: string,
  nativeTools = false,
): string {
  const interpolate = (value: string) =>
    value
      .replaceAll("{{PLAN_TOOL_NAME}}", PLAN_TOOL_NAME)
      .replaceAll("{{FINISH_TOOL_NAME}}", FINISH_TOOL_NAME);
  const toolList = tools
    .map((tool) =>
      AGENT_PROMPT.toolListFormat
        .replace("{{name}}", tool.name)
        .replace("{{description}}", tool.description),
    )
    .join("\n");
  const common = AGENT_PROMPT.common.map(interpolate);
  const instructions = (
    nativeTools ? AGENT_PROMPT.nativeInstructions : AGENT_PROMPT.jsonInstructions
  ).map(interpolate);
  const parts = [...common, ...instructions, toolList];

  if (projectContext.trim()) {
    parts.push(AGENT_PROMPT.projectContextHeader, projectContext.trim());
  }

  return parts.join("\n");
}

function jsonObjectCandidate(
  raw: string,
): { ok: true; candidate: Record<string, unknown> } | { ok: false; error: string } {
  let text = raw.trim();

  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  }

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start < 0 || end <= start) {
    return { ok: false, error: "The response did not contain a JSON object." };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return { ok: false, error: "The response was not valid JSON." };
  }

  if (!parsed || typeof parsed !== "object" || !("action" in parsed)) {
    return { ok: false, error: "The JSON object has no action." };
  }

  return { ok: true, candidate: parsed as Record<string, unknown> };
}

export function jsonInvocationKind(raw: string): "plan" | "tool" | "finish" | null {
  const extracted = jsonObjectCandidate(raw);

  if (!extracted.ok) {
    return null;
  }

  return extracted.candidate.action === "plan" ||
    extracted.candidate.action === "tool" ||
    extracted.candidate.action === "finish"
    ? extracted.candidate.action
    : null;
}

export function parseAgentAction(
  raw: string,
  allowedTools: string[],
): { ok: true; action: AgentAction } | { ok: false; error: string } {
  const extracted = jsonObjectCandidate(raw);

  if (!extracted.ok) {
    return extracted;
  }

  const candidate = extracted.candidate;

  if (candidate.action === "plan") {
    if (
      !Array.isArray(candidate.steps) ||
      candidate.steps.length === 0 ||
      candidate.steps.length > 12 ||
      candidate.steps.some(
        (step) => typeof step !== "string" || step.trim().length === 0 || step.length > 300,
      )
    ) {
      return { ok: false, error: "The plan must contain 1-12 short step strings." };
    }

    return {
      ok: true,
      action: {
        action: "plan",
        steps: candidate.steps.map((step) => (step as string).trim()),
      },
    };
  }

  if (candidate.action === "tool") {
    if (typeof candidate.tool !== "string" || !allowedTools.includes(candidate.tool)) {
      return { ok: false, error: "The requested tool is not available." };
    }

    if (!candidate.input || typeof candidate.input !== "object" || Array.isArray(candidate.input)) {
      return { ok: false, error: "The tool input must be a JSON object." };
    }

    return {
      ok: true,
      action: {
        action: "tool",
        tool: candidate.tool,
        input: candidate.input as Record<string, unknown>,
      },
    };
  }

  if (candidate.action === "finish") {
    if (
      typeof candidate.summary !== "string" ||
      candidate.summary.trim().length === 0 ||
      candidate.summary.length > 8_000
    ) {
      return { ok: false, error: "Finish requires a summary string." };
    }

    return {
      ok: true,
      action: { action: "finish", summary: candidate.summary.trim() },
    };
  }

  return { ok: false, error: "The action is not supported." };
}

function totalChars(messages: AgentModelMessage[]): number {
  return messages.reduce((total, message) => total + message.content.length, 0);
}

export type TrimMessagesResult =
  { ok: true; messages: AgentModelMessage[] } | { ok: false; error: string };

type MessageGroup = {
  messages: AgentModelMessage[];
  chars: number;
};

function groupMessages(
  messages: AgentModelMessage[],
): { ok: true; groups: MessageGroup[] } | { ok: false; error: string } {
  const groups: MessageGroup[] = [];
  let index = 1;

  while (index < messages.length) {
    const message = messages[index];

    if (message.role === "tool") {
      return {
        ok: false,
        error: "History contains a tool result without a preceding assistant tool call.",
      };
    }

    if (message.role === "assistant" && message.toolCalls?.length) {
      const expectedIds = new Set(message.toolCalls.map((call) => call.id));

      if (expectedIds.size !== message.toolCalls.length) {
        return { ok: false, error: "Assistant tool calls contain duplicate ids." };
      }

      const group = [message];
      const resultIds = new Set<string>();
      let cursor = index + 1;

      while (cursor < messages.length && messages[cursor].role === "tool") {
        const result = messages[cursor];
        const resultId = result.toolCallId;

        if (!resultId || !expectedIds.has(resultId)) {
          return {
            ok: false,
            error: "Tool result does not match an assistant tool-call id.",
          };
        }

        if (resultIds.has(resultId)) {
          return {
            ok: false,
            error: `History contains duplicate tool results for ${resultId}.`,
          };
        }

        resultIds.add(resultId);
        group.push(result);
        cursor += 1;
      }

      if (resultIds.size !== expectedIds.size) {
        return {
          ok: false,
          error: "An assistant tool call is missing its tool result.",
        };
      }

      groups.push({ messages: group, chars: totalChars(group) });
      index = cursor;
      continue;
    }

    if (message.role === "assistant" && messages[index + 1]?.role === "user") {
      const group = [message, messages[index + 1]];
      groups.push({ messages: group, chars: totalChars(group) });
      index += 2;
      continue;
    }

    const group = [message];
    groups.push({ messages: group, chars: totalChars(group) });
    index += 1;
  }

  return { ok: true, groups };
}

export function trimMessages(input: AgentModelMessage[], maxChars: number): TrimMessagesResult {
  if (input.length === 0) {
    return { ok: false, error: "Conversation history is empty." };
  }

  if (input[0].role !== "user") {
    return { ok: false, error: "Conversation history must start with the user goal." };
  }

  const messages = input.map((message) => ({
    ...message,
    ...(message.toolCalls ? { toolCalls: [...message.toolCalls] } : {}),
  }));
  const grouped = groupMessages(messages);

  if (!grouped.ok) {
    return grouped;
  }

  const goal = messages[0];
  const keptGroups = [...grouped.groups];
  let chars = goal.content.length + keptGroups.reduce((total, group) => total + group.chars, 0);

  while (keptGroups.length > 0 && chars > maxChars) {
    const removed = keptGroups.shift();
    if (removed) {
      chars -= removed.chars;
    }
  }

  if (chars > maxChars) {
    return {
      ok: false,
      error: `The agent conversation cannot fit safely within the ${maxChars}-character context budget.`,
    };
  }

  return {
    ok: true,
    messages: [goal, ...keptGroups.flatMap((group) => group.messages)],
  };
}

export async function runAgentLoop(options: AgentLoopOptions): Promise<AgentLoopResult> {
  const goal = options.goal.trim();

  if (!goal) {
    return { status: "failed", error: "The agent goal is empty.", steps: [] };
  }

  if (!options.signal) {
    return { status: "failed", error: "An abort signal is required.", steps: [] };
  }

  const maxSteps = Math.min(Math.max(options.maxSteps ?? 6, 1), 12);
  const maxContextChars = Math.min(Math.max(options.maxContextChars ?? 60_000, 8_000), 200_000);
  const nativeTools = options.nativeTools ?? false;
  const requirePlan = options.requirePlan ?? true;
  const toolTimeoutMs = clamp(
    options.toolTimeoutMs ?? DEFAULT_TOOL_TIMEOUT_MS,
    MIN_TOOL_TIMEOUT_MS,
    MAX_TOOL_TIMEOUT_MS,
  );
  const maxToolCalls = clamp(
    options.maxToolCalls ?? DEFAULT_MAX_TOOL_CALLS,
    1,
    MAX_TOOL_CALLS_LIMIT,
  );
  const maxDuplicateToolCalls = clamp(
    options.maxDuplicateToolCalls ?? DEFAULT_MAX_DUPLICATE_TOOL_CALLS,
    1,
    MAX_DUPLICATE_TOOL_CALLS_LIMIT,
  );
  const allowedTools = options.tools.map((tool) => tool.name);
  const steps: AgentLoopEvent[] = [];
  const emit = async (event: Omit<AgentLoopEvent, "index">) => {
    const step = { ...event, index: steps.length + 1 };
    steps.push(step);
    await options.onEvent(step);
  };
  const pendingForReview: AgentToolPending[] = [];
  const cleanedPendingKeys = new Set<string>();
  const cleanupPendingItems = async (pending: AgentToolPending[]) => {
    for (const item of pending) {
      const key = `${item.kind}:${item.id}`;

      if (cleanedPendingKeys.has(key)) {
        continue;
      }

      cleanedPendingKeys.add(key);

      try {
        await options.cleanupPending?.(item);
      } catch {
        // Cancellation cleanup is best-effort; the cancel result is still primary.
      }
    }
  };
  const cleanupPendingForCancellation = async () => {
    await cleanupPendingItems(pendingForReview.splice(0));
  };
  const handoffPending = () => {
    pendingForReview.length = 0;
  };
  const cancelLoop = async (): Promise<AgentLoopResult> => {
    await cleanupPendingForCancellation();
    await emit({ kind: "error", title: "Agent cancelled", status: "error" });
    return { status: "cancelled", steps };
  };

  if (options.signal.aborted) {
    return cancelLoop();
  }

  let messages: AgentModelMessage[] = [
    {
      role: "user",
      content: [
        `Goal:\n${goal}`,
        options.projectContext.trim() ? `Project context:\n${options.projectContext}` : "",
        nativeTools
          ? `Use the provided tools. Call ${PLAN_TOOL_NAME} before substantive modifications and ${FINISH_TOOL_NAME} when finished.`
          : "Return exactly one JSON action.",
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
  ];
  let parseFailures = 0;
  let nonFinalFailures = 0;
  let planRecoveryFailures = 0;
  let planRecorded = false;
  let toolCallsUsed = 0;
  const seenToolCalls = new Map<string, number>();
  const pendingPrecommitted = (options.precommittedResults ?? []).map((entry) => ({
    entry,
    disposed: false,
  }));

  const consumeToolInvocation = async (): Promise<AgentLoopResult | null> => {
    if (toolCallsUsed >= maxToolCalls) {
      const error = `The agent reached the tool call budget (${maxToolCalls}).`;
      await emit({
        kind: "error",
        title: "Tool budget exhausted",
        detail: `[tool_budget_exhausted] ${error}`,
        status: "error",
      });
      return { status: "failed", error, errorCode: "tool_budget_exhausted", steps };
    }

    toolCallsUsed += 1;
    return null;
  };

  const executeGuardedTool = async (
    name: string,
    input: Record<string, unknown>,
  ): Promise<AgentToolResult> => {
    if (options.signal.aborted) {
      return cancelledToolResult();
    }

    const fingerprint = `${name}:${stableStringify(input)}`;
    const previousCount = seenToolCalls.get(fingerprint) ?? 0;

    if (previousCount >= maxDuplicateToolCalls) {
      return {
        ok: false,
        content: "",
        error: `Duplicate tool call blocked: ${name} was already requested with the same arguments.`,
        errorCode: "duplicate_action",
      };
    }

    seenToolCalls.set(fingerprint, previousCount + 1);
    const toolController = new AbortController();
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    return new Promise<AgentToolResult>((resolve) => {
      const cleanup = () => {
        if (timer !== undefined) {
          clearTimeout(timer);
          timer = undefined;
        }

        options.signal.removeEventListener("abort", onParentAbort);
      };
      const finish = (result: AgentToolResult) => {
        if (settled) {
          return;
        }

        settled = true;
        cleanup();
        resolve(result);
      };
      const onParentAbort = () => {
        toolController.abort();
        finish(cancelledToolResult());
      };

      options.signal.addEventListener("abort", onParentAbort, { once: true });

      if (options.signal.aborted) {
        onParentAbort();
        return;
      }

      timer = setTimeout(() => {
        toolController.abort();
        finish({
          ok: false,
          content: "",
          error: `Tool ${name} timed out after ${toolTimeoutMs} ms.`,
          errorCode: "tool_timeout",
        });
      }, toolTimeoutMs);

      Promise.resolve()
        .then(() => options.executeTool(name, input, toolController.signal))
        .then(
          (result) => {
            if (settled) {
              if (result.ok && result.pending) {
                void cleanupPendingItems([result.pending]);
              }
              return;
            }

            finish(result);
          },
          (error) => {
            finish({
              ok: false,
              content: "",
              error: error instanceof Error ? error.message : "The tool failed.",
              errorCode: options.signal.aborted ? "cancelled" : "tool_error",
            });
          },
        );
    });
  };

  const parseNativePlan = (input: Record<string, unknown>): string[] | null => {
    const steps = input.steps;

    if (
      !Array.isArray(steps) ||
      steps.length === 0 ||
      steps.length > 12 ||
      steps.some(
        (step) => typeof step !== "string" || step.trim().length === 0 || step.length > 300,
      )
    ) {
      return null;
    }

    return steps.map((step) => (step as string).trim());
  };

  const parseNativeFinish = (input: Record<string, unknown>): string | null => {
    const summary = input.summary;

    if (typeof summary !== "string") {
      return null;
    }

    const trimmed = summary.trim();
    return trimmed.length > 0 && trimmed.length <= 8_000 ? trimmed : null;
  };

  const toolErrorText = (result: AgentToolResult): string =>
    result.errorCode
      ? `[${result.errorCode}] ${result.error ?? "Tool failed"}`
      : (result.error ?? "Tool failed");

  for (let step = 0; step < maxSteps; step += 1) {
    if (options.signal.aborted) {
      return cancelLoop();
    }

    // Pending staged changes/commands are now handed off for user review. A
    // cancellation before this point cleans them up in cancelLoop().
    handoffPending();

    let response: string | AgentModelResponse;

    try {
      response = await options.callModel(messages, options.signal);
    } catch (error) {
      if (options.signal.aborted) {
        return cancelLoop();
      }

      const message = error instanceof Error ? error.message : "The model request failed.";
      await emit({
        kind: "error",
        title: "Model request failed",
        detail: message,
        status: "error",
      });
      return { status: "failed", error: message, steps };
    }

    if (options.signal.aborted) {
      return cancelLoop();
    }

    const raw = typeof response === "string" ? response : response.text;
    const nativeCalls = typeof response === "string" ? [] : (response.toolCalls ?? []).slice(0, 8);
    const responseId = typeof response === "string" ? undefined : response.responseId;
    const responseScope: Array<{ entry: PrecommittedToolResult; consumed: boolean }> = [];

    if (responseId) {
      for (const item of pendingPrecommitted) {
        if (!item.disposed && item.entry.responseId === responseId) {
          item.disposed = true;
          responseScope.push({ entry: item.entry, consumed: false });
        }
      }
    }

    if (nativeCalls.length > 0) {
      messages.push({
        role: "assistant",
        content: raw.slice(0, 8_000),
        toolCalls: nativeCalls,
      });

      for (const call of nativeCalls) {
        if (options.signal.aborted) {
          return cancelLoop();
        }

        const budgetFailure = await consumeToolInvocation();

        if (budgetFailure) {
          return budgetFailure;
        }

        const precommitted = responseScope.find(
          (item) =>
            !item.consumed &&
            item.entry.kind === "native" &&
            item.entry.toolCallId === call.id &&
            item.entry.toolName === call.name,
        );

        if (precommitted && precommitted.entry.kind === "native") {
          precommitted.consumed = true;
          const precommittedResult = precommitted.entry.result;

          if (options.signal.aborted) {
            return cancelLoop();
          }

          if (precommittedResult.ok && precommittedResult.pending) {
            pendingForReview.push(precommittedResult.pending);
          }

          const detail = (
            precommittedResult.ok ? precommittedResult.content : toolErrorText(precommittedResult)
          ).slice(0, MAX_TOOL_RESULT_CHARS);
          await emit({
            kind: "tool",
            title: call.name,
            detail,
            status: precommittedResult.ok ? "ok" : "error",
          });
          messages.push({
            role: "tool",
            content: precommittedResult.ok
              ? precommittedResult.content.slice(0, MAX_TOOL_RESULT_CHARS)
              : `Error: ${toolErrorText(precommittedResult).slice(0, 4_000)}`,
            toolCallId: call.id,
            toolName: call.name,
          });
          continue;
        }

        const input = call.arguments ?? {};

        if (call.name === PLAN_TOOL_NAME) {
          const planSteps = parseNativePlan(input);

          if (!planSteps) {
            planRecoveryFailures += 1;
            const error = "The plan tool requires 1-12 non-empty step strings.";
            await emit({ kind: "error", title: "Invalid plan", detail: error, status: "error" });
            messages.push({
              role: "tool",
              content: `Error: [invalid_plan] ${error}`,
              toolCallId: call.id,
              toolName: call.name,
            });

            if (planRecoveryFailures >= MAX_RECOVERY_ATTEMPTS) {
              return { status: "failed", error, steps };
            }

            continue;
          }

          planRecorded = true;
          planRecoveryFailures = 0;
          await emit({
            kind: "plan",
            title: "Plan",
            detail: planSteps.join("\n"),
            status: "info",
          });
          messages.push({
            role: "tool",
            content: "Plan recorded. Continue with the next tool call or finish.",
            toolCallId: call.id,
            toolName: call.name,
          });
          continue;
        }

        if (call.name === FINISH_TOOL_NAME) {
          const summary = parseNativeFinish(input);

          if (!summary) {
            parseFailures += 1;
            const error = "The finish tool requires a non-empty summary.";
            await emit({
              kind: "error",
              title: "Invalid finish",
              detail: error,
              status: "error",
            });
            messages.push({
              role: "tool",
              content: `Error: [invalid_finish] ${error}`,
              toolCallId: call.id,
              toolName: call.name,
            });

            if (parseFailures >= MAX_RECOVERY_ATTEMPTS) {
              return { status: "failed", error, steps };
            }

            continue;
          }

          await emit({
            kind: "finish",
            title: "Completed",
            detail: summary,
            status: "ok",
          });
          handoffPending();
          return { status: "completed", summary, steps };
        }

        if (!allowedTools.includes(call.name)) {
          const error = `[unknown_tool] The requested tool "${call.name}" is not available.`;
          await emit({ kind: "tool", title: call.name, detail: error, status: "error" });
          messages.push({
            role: "tool",
            content: `Error: [unknown_tool] ${error}`,
            toolCallId: call.id,
            toolName: call.name,
          });
          continue;
        }

        if (requirePlan && isMutatingTool(call.name) && !planRecorded) {
          planRecoveryFailures += 1;
          const error = `Call ${PLAN_TOOL_NAME} with an execution plan before using ${call.name}.`;
          await emit({
            kind: "tool",
            title: call.name,
            detail: `[plan_required] ${error}`,
            status: "error",
          });
          messages.push({
            role: "tool",
            content: `Error: [plan_required] ${error}`,
            toolCallId: call.id,
            toolName: call.name,
          });

          if (planRecoveryFailures >= MAX_RECOVERY_ATTEMPTS) {
            return { status: "failed", error, steps };
          }

          continue;
        }

        const result = await executeGuardedTool(call.name, input);

        if (result.ok && result.pending) {
          pendingForReview.push(result.pending);
        }

        if (options.signal.aborted) {
          return cancelLoop();
        }

        const detail = (result.ok ? result.content : toolErrorText(result)).slice(
          0,
          MAX_TOOL_RESULT_CHARS,
        );
        await emit({
          kind: "tool",
          title: call.name,
          detail,
          status: result.ok ? "ok" : "error",
        });
        messages.push({
          role: "tool",
          content: result.ok
            ? result.content.slice(0, MAX_TOOL_RESULT_CHARS)
            : `Error: ${toolErrorText(result).slice(0, 4_000)}`,
          toolCallId: call.id,
          toolName: call.name,
        });
      }

      const trimmed = trimMessages(messages, maxContextChars);

      if (!trimmed.ok) {
        await emit({
          kind: "error",
          title: "Context budget exceeded",
          detail: trimmed.error,
          status: "error",
        });
        return { status: "failed", error: trimmed.error, steps };
      }

      messages = trimmed.messages;
      continue;
    }

    const jsonKind = jsonInvocationKind(raw);

    if (jsonKind) {
      const budgetFailure = await consumeToolInvocation();

      if (budgetFailure) {
        return budgetFailure;
      }
    }

    const parsed = parseAgentAction(raw, allowedTools);

    if (!parsed.ok) {
      const responseDetail = raw.trim()
        ? `${parsed.error}\n\nModel response:\n${raw.slice(0, 4_000)}`
        : parsed.error;

      if (nativeTools) {
        nonFinalFailures += 1;
        await emit({
          kind: "error",
          title: raw.trim() ? "Non-final model response" : "Empty model response",
          detail: responseDetail,
          status: "error",
        });

        if (nonFinalFailures >= MAX_RECOVERY_ATTEMPTS) {
          const error = raw.trim()
            ? "The model returned a non-final response without tool calls or a finish call."
            : "The model returned an empty response without tool calls or a finish call.";
          return { status: "failed", error, steps };
        }

        if (raw.trim()) {
          messages.push({ role: "assistant", content: raw.slice(0, 8_000) });
          messages.push({
            role: "user",
            content: `Your previous response was not a final answer and did not call a tool or ${FINISH_TOOL_NAME}. Continue by calling a tool or ${FINISH_TOOL_NAME}.`,
          });
        }

        const trimmed = trimMessages(messages, maxContextChars);

        if (!trimmed.ok) {
          await emit({
            kind: "error",
            title: "Context budget exceeded",
            detail: trimmed.error,
            status: "error",
          });
          return { status: "failed", error: trimmed.error, steps };
        }

        messages = trimmed.messages;
        continue;
      }

      parseFailures += 1;
      await emit({
        kind: "error",
        title: "Invalid agent action",
        detail: responseDetail,
        status: "error",
      });

      if (parseFailures >= MAX_RECOVERY_ATTEMPTS) {
        return { status: "failed", error: parsed.error, steps };
      }

      if (raw.trim()) {
        messages.push({ role: "assistant", content: raw.slice(0, 8_000) });
        messages.push({
          role: "user",
          content: `The previous response was invalid: ${parsed.error} Return exactly one JSON action.`,
        });
      }

      const trimmed = trimMessages(messages, maxContextChars);

      if (!trimmed.ok) {
        await emit({
          kind: "error",
          title: "Context budget exceeded",
          detail: trimmed.error,
          status: "error",
        });
        return { status: "failed", error: trimmed.error, steps };
      }

      messages = trimmed.messages;
      continue;
    }

    const action = parsed.action;

    if (action.action === "plan") {
      planRecorded = true;
      planRecoveryFailures = 0;
      await emit({
        kind: "plan",
        title: "Plan",
        detail: action.steps.join("\n"),
        status: "info",
      });
      messages.push({ role: "assistant", content: raw.slice(0, 8_000) });
      messages.push({
        role: "user",
        content: "Plan recorded. Continue with the next single tool action or finish.",
      });

      const trimmed = trimMessages(messages, maxContextChars);

      if (!trimmed.ok) {
        await emit({
          kind: "error",
          title: "Context budget exceeded",
          detail: trimmed.error,
          status: "error",
        });
        return { status: "failed", error: trimmed.error, steps };
      }

      messages = trimmed.messages;
      continue;
    }

    if (action.action === "tool") {
      const actionFingerprint = stableStringify(action.input);
      const precommittedJson = responseScope.find(
        (item) =>
          !item.consumed &&
          item.entry.kind === "json" &&
          item.entry.toolName === action.tool &&
          stableStringify(item.entry.toolInput) === actionFingerprint,
      );

      if (precommittedJson && precommittedJson.entry.kind === "json") {
        precommittedJson.consumed = true;
        const result = precommittedJson.entry.result;

        if (options.signal.aborted) {
          return cancelLoop();
        }

        if (result.ok && result.pending) {
          pendingForReview.push(result.pending);
        }

        await emit({
          kind: "tool",
          title: action.tool,
          detail: (result.ok ? result.content : toolErrorText(result)).slice(
            0,
            MAX_TOOL_RESULT_CHARS,
          ),
          status: result.ok ? "ok" : "error",
        });

        messages.push({ role: "assistant", content: raw.slice(0, 8_000) });
        messages.push({
          role: "user",
          content: result.ok
            ? `Tool ${action.tool} result:\n${result.content.slice(0, MAX_TOOL_RESULT_CHARS)}`
            : `Tool ${action.tool} failed: ${toolErrorText(result).slice(0, 4_000)}`,
        });

        const trimmed = trimMessages(messages, maxContextChars);

        if (!trimmed.ok) {
          await emit({
            kind: "error",
            title: "Context budget exceeded",
            detail: trimmed.error,
            status: "error",
          });
          return { status: "failed", error: trimmed.error, steps };
        }

        messages = trimmed.messages;
        continue;
      }

      if (requirePlan && isMutatingTool(action.tool) && !planRecorded) {
        planRecoveryFailures += 1;
        const error = `Call ${PLAN_TOOL_NAME} with an execution plan before using ${action.tool}.`;
        await emit({
          kind: "error",
          title: "Plan required",
          detail: `[plan_required] ${error}`,
          status: "error",
        });

        if (planRecoveryFailures >= MAX_RECOVERY_ATTEMPTS) {
          return { status: "failed", error, steps };
        }

        messages.push({ role: "assistant", content: raw.slice(0, 8_000) });
        messages.push({
          role: "user",
          content: `The previous tool call was blocked: ${error} Return a plan action first.`,
        });

        const trimmed = trimMessages(messages, maxContextChars);

        if (!trimmed.ok) {
          return { status: "failed", error: trimmed.error, steps };
        }

        messages = trimmed.messages;
        continue;
      }

      const result = await executeGuardedTool(action.tool, action.input);

      if (result.ok && result.pending) {
        pendingForReview.push(result.pending);
      }

      if (options.signal.aborted) {
        return cancelLoop();
      }

      await emit({
        kind: "tool",
        title: action.tool,
        detail: (result.ok ? result.content : toolErrorText(result)).slice(
          0,
          MAX_TOOL_RESULT_CHARS,
        ),
        status: result.ok ? "ok" : "error",
      });

      messages.push({ role: "assistant", content: raw.slice(0, 8_000) });
      messages.push({
        role: "user",
        content: result.ok
          ? `Tool ${action.tool} result:\n${result.content.slice(0, MAX_TOOL_RESULT_CHARS)}`
          : `Tool ${action.tool} failed: ${toolErrorText(result).slice(0, 4_000)}`,
      });

      const trimmed = trimMessages(messages, maxContextChars);

      if (!trimmed.ok) {
        await emit({
          kind: "error",
          title: "Context budget exceeded",
          detail: trimmed.error,
          status: "error",
        });
        return { status: "failed", error: trimmed.error, steps };
      }

      messages = trimmed.messages;
      continue;
    }

    await emit({
      kind: "finish",
      title: "Completed",
      detail: action.summary,
      status: "ok",
    });
    handoffPending();

    return { status: "completed", summary: action.summary, steps };
  }

  const error = `The agent reached the ${maxSteps}-step limit without finishing.`;
  await emit({ kind: "error", title: "Step limit reached", detail: error, status: "error" });
  return { status: "failed", error, steps };
}

export * from "./context-budget";
export * from "./context-snapshot";
export * from "./test-summary-parser";
