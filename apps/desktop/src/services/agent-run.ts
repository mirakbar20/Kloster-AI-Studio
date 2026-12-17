import {
  buildAgentSystemPrompt,
  FINISH_TOOL_NAME,
  PLAN_TOOL_NAME,
  runAgentLoop,
  type AgentLoopResult,
  type AgentToolDefinition,
} from "@kloster/agent-core";
import type { SelectedModel, ToolDefinition } from "@kloster/ai-protocol";
import { appendAgentStep, createAgentRun, updateAgentRun } from "@/services/agent";
import { buildProjectContext } from "@/services/agent-context";
import { createAgentModelCaller } from "@/services/agent-model";
import { executeAgentTool, rejectPendingAgentOperation, AGENT_TOOLS } from "@/services/agent-tools";
import { toErrorMessage } from "@/services/tauri";
import type { AgentRun, AgentStep } from "@/types/agent";
import type { Project } from "@/types/project";

export interface ProjectAgentOptions {
  project: Project;
  chatId: string;
  goal: string;
  model: SelectedModel;
  mode?: "edit" | "agent";
  signal: AbortSignal;
  onStep?: (step: AgentStep) => void;
}

export interface ProjectAgentOutput {
  run: AgentRun;
  result: AgentLoopResult;
}

const AGENT_CONTROL_TOOLS: AgentToolDefinition[] = [
  {
    name: PLAN_TOOL_NAME,
    description:
      "Record an explicit execution plan with 1-12 concrete steps before any file modification or command proposal. The plan is informational only and does not authorize changes.",
    parameters: {
      type: "object",
      properties: {
        steps: {
          type: "array",
          items: { type: "string" },
          minItems: 1,
          maxItems: 12,
        },
      },
      required: ["steps"],
      additionalProperties: false,
    },
  },
  {
    name: FINISH_TOOL_NAME,
    description:
      "Finish the agent run with a concise final summary grounded in the tool results. Required to complete a native-tool run.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Concise final summary for the user." },
      },
      required: ["summary"],
      additionalProperties: false,
    },
  },
];

const AGENT_PROVIDER_TOOLS: AgentToolDefinition[] = [...AGENT_TOOLS, ...AGENT_CONTROL_TOOLS];

export async function runProjectAgent(options: ProjectAgentOptions): Promise<ProjectAgentOutput> {
  const run = await createAgentRun({
    chatId: options.chatId,
    goal: options.goal,
    mode: options.mode ?? "agent",
    provider: options.model.provider,
    modelId: options.model.model,
  });

  const timeoutController = new AbortController();
  const timeoutId = window.setTimeout(() => timeoutController.abort(), 120_000);
  const combinedSignal = AbortSignal.any([options.signal, timeoutController.signal]);

  try {
    const projectContext = await buildProjectContext(options.project);
    const systemInstructions = buildAgentSystemPrompt(AGENT_PROVIDER_TOOLS, projectContext, true);
    const fallbackSystemInstructions = buildAgentSystemPrompt(
      AGENT_PROVIDER_TOOLS,
      projectContext,
      false,
    );
    const tools: ToolDefinition[] = AGENT_PROVIDER_TOOLS.map((tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters ?? { type: "object", properties: {} },
    }));
    const callModel = createAgentModelCaller({
      provider: options.model.provider,
      model: options.model.model,
      systemInstructions,
      fallbackSystemInstructions,
      tools,
    });

    let result = await runAgentLoop({
      goal: options.goal,
      projectContext: "",
      tools: AGENT_TOOLS,
      callModel,
      nativeTools: true,
      executeTool: (name, input, signal) =>
        executeAgentTool(
          {
            projectId: options.project.id,
            chatId: options.chatId,
            runId: run.id,
          },
          name,
          input,
          signal,
        ),
      cleanupPending: rejectPendingAgentOperation,
      signal: combinedSignal,
      maxSteps: (options.mode ?? "agent") === "edit" ? 4 : 6,
      maxContextChars: 60_000,
      maxToolCalls: (options.mode ?? "agent") === "edit" ? 8 : 20,
      toolTimeoutMs: 30_000,
      requirePlan: true,
      onEvent: async (event) => {
        const step = await appendAgentStep(run.id, {
          kind: event.kind,
          title: event.title,
          detail: event.detail ?? null,
          status: event.status,
        });
        options.onStep?.(step);
      },
    });

    if (
      timeoutController.signal.aborted &&
      !options.signal.aborted &&
      result.status !== "completed"
    ) {
      result = {
        ...result,
        status: "failed",
        error: "The agent reached the 120-second time limit.",
      };
    }

    const status =
      result.status === "completed"
        ? "completed"
        : result.status === "cancelled"
          ? "cancelled"
          : "error";
    const finished = await updateAgentRun(run.id, {
      status,
      summary: result.summary ?? null,
      error: result.error ?? null,
    });

    return { run: finished, result };
  } catch (error) {
    try {
      await updateAgentRun(run.id, {
        status: "error",
        error: toErrorMessage(error),
      });
    } catch {
      // Preserve the original failure for the caller.
    }

    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
