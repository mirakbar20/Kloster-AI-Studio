export type StagedChangeKind = "create" | "modify" | "delete";
export type StagedChangeStatus = "pending" | "accepted" | "rejected" | "conflict";

export interface StagedChangeSummary {
  id: string;
  projectId: string;
  chatId: string | null;
  agentRunId: string | null;
  relativePath: string;
  changeKind: StagedChangeKind;
  status: StagedChangeStatus;
  error: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface StagedChangeDetail {
  summary: StagedChangeSummary;
  baseContent: string | null;
  proposedContent: string;
}
