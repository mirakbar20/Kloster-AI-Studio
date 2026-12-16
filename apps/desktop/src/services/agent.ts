import { invokeDesktop } from "@/services/tauri";
import type { AgentRun, AgentStep, ProjectFileSearchHit, ProjectInfoSummary } from "@/types/agent";

export async function createAgentRun(input: {
  chatId: string;
  goal: string;
  mode?: string;
  provider?: string | null;
  modelId?: string | null;
}): Promise<AgentRun> {
  return invokeDesktop<AgentRun>("create_agent_run", {
    chatId: input.chatId,
    goal: input.goal,
    mode: input.mode ?? "agent",
    provider: input.provider ?? null,
    modelId: input.modelId ?? null,
  });
}

export async function updateAgentRun(
  id: string,
  input: {
    status: string;
    summary?: string | null;
    error?: string | null;
  },
): Promise<AgentRun> {
  return invokeDesktop<AgentRun>("update_agent_run", {
    id,
    status: input.status,
    summary: input.summary ?? null,
    error: input.error ?? null,
  });
}

export async function appendAgentStep(
  runId: string,
  input: {
    kind: string;
    title: string;
    detail?: string | null;
    status: string;
  },
): Promise<AgentStep> {
  return invokeDesktop<AgentStep>("append_agent_step", {
    runId,
    kind: input.kind,
    title: input.title,
    detail: input.detail ?? null,
    status: input.status,
  });
}

export async function listAgentRuns(chatId: string): Promise<AgentRun[]> {
  return invokeDesktop<AgentRun[]>("list_agent_runs", { chatId });
}

export async function listAgentSteps(runId: string): Promise<AgentStep[]> {
  return invokeDesktop<AgentStep[]>("list_agent_steps", { runId });
}

export async function searchProjectFiles(
  projectId: string,
  query: string,
  limit = 20,
): Promise<ProjectFileSearchHit[]> {
  return invokeDesktop<ProjectFileSearchHit[]>("search_project_files", {
    projectId,
    query,
    limit,
  });
}

export async function getProjectInfo(projectId: string): Promise<ProjectInfoSummary> {
  return invokeDesktop<ProjectInfoSummary>("get_project_info", { projectId });
}
