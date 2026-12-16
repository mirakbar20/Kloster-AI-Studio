import { invokeDesktop } from "@/services/tauri";
import type {
  StagedChangeDetail,
  StagedChangeKind,
  StagedChangeSummary,
} from "@/types/staged-change";

export async function listStagedChanges(projectId: string): Promise<StagedChangeSummary[]> {
  return invokeDesktop<StagedChangeSummary[]>("list_staged_changes", { projectId });
}

export async function getStagedChange(id: string): Promise<StagedChangeDetail> {
  return invokeDesktop<StagedChangeDetail>("get_staged_change", { id });
}

export async function applyStagedChange(id: string): Promise<StagedChangeSummary> {
  return invokeDesktop<StagedChangeSummary>("apply_staged_change", { id });
}

export async function rejectStagedChange(id: string): Promise<StagedChangeSummary> {
  return invokeDesktop<StagedChangeSummary>("reject_staged_change", { id });
}

export async function stageFileChange(input: {
  projectId: string;
  chatId?: string | null;
  agentRunId?: string | null;
  relativePath: string;
  changeKind: StagedChangeKind;
  content: string;
}): Promise<StagedChangeDetail> {
  return invokeDesktop<StagedChangeDetail>("stage_file_change", {
    projectId: input.projectId,
    chatId: input.chatId ?? null,
    agentRunId: input.agentRunId ?? null,
    relativePath: input.relativePath,
    changeKind: input.changeKind,
    content: input.content,
  });
}
