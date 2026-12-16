import type { AgentStepKind, AgentStepStatus } from "@kloster/agent-core";

export type AgentRunStatus = "running" | "completed" | "cancelled" | "error";

export interface AgentRun {
  id: string;
  chatId: string;
  goal: string;
  mode: string;
  provider: string | null;
  modelId: string | null;
  status: AgentRunStatus;
  summary: string | null;
  error: string | null;
  stepCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface AgentStep {
  id: string;
  runId: string;
  stepIndex: number;
  kind: AgentStepKind;
  title: string;
  detail: string | null;
  status: AgentStepStatus;
  createdAt: number;
}

export interface ProjectFileSearchHit {
  relativePath: string;
  kind: string;
  snippet: string | null;
}

export interface ProjectInfoSummary {
  name: string;
  rootPath: string;
  topLevelEntries: string[];
  hasReadme: boolean;
  hasGit: boolean;
  hasPackageJson: boolean;
  hasCargoToml: boolean;
  hasPyproject: boolean;
}
