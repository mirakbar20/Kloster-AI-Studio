export type CommandRiskLevel = "low" | "medium" | "high";

export type CommandStatus =
  "pending" | "running" | "completed" | "failed" | "cancelled" | "timed_out" | "rejected";

export interface CommandRunSummary {
  id: string;
  projectId: string;
  chatId: string | null;
  agentRunId: string | null;
  program: string;
  arguments: string[];
  cwdRelative: string;
  reason: string | null;
  riskLevel: CommandRiskLevel;
  status: CommandStatus;
  exitCode: number | null;
  error: string | null;
  outputTruncated: boolean;
  timeoutSeconds: number;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
}

export interface CommandRunDetail {
  summary: CommandRunSummary;
  stdout: string | null;
  stderr: string | null;
}

export type CommandStreamEvent =
  | { kind: "started"; id: string; startedAt: number }
  | { kind: "stdout"; chunk: string }
  | { kind: "stderr"; chunk: string }
  | {
      kind: "finished";
      id: string;
      status: CommandStatus;
      exitCode: number | null;
      outputTruncated: boolean;
    };
