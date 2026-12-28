import type { ParsedTestSummary } from "@kloster/agent-core";
import type { ReasoningLevel } from "@kloster/ai-protocol";

export type { ParsedTestSummary };

export type DurableRunStatus =
  | "created"
  | "planning"
  | "executing_model"
  | "executing_tools"
  | "awaiting_approval"
  | "awaiting_operation_results"
  | "resuming"
  | "completed"
  | "failed"
  | "cancelled"
  | "interrupted";

export type DurableResponseOutcome =
  | "native_tool_calls"
  | "json_tool_action"
  | "json_plan_action"
  | "json_finish_action"
  | "native_non_final_continuation"
  | "native_non_final_failure"
  | "json_parse_continuation"
  | "json_parse_failure";

export type DurableCheckpointStateAfter =
  "executing_tools" | "executing_model" | "completed" | "failed";

export interface DurableModelSettings {
  maxTokens?: number;
  reasoning?: ReasoningLevel;
}

export interface DurableLoopLimits {
  maxSteps: number;
  maxContextChars: number;
  maxToolCalls: number;
  toolTimeoutMs: number;
  maxDuplicateToolCalls: number;
  requirePlan: boolean;
}

export interface LimitExtension {
  additionalSteps: number;
  additionalToolCalls: number;
}

export interface CreateDurableAgentRunInput {
  chatId: string;
  goal: string;
  mode: "ask" | "edit" | "agent";
  provider: string;
  modelId: string;
  modelSettings: DurableModelSettings;
  loopLimits: DurableLoopLimits;
  contextSnapshot?: string | null;
  initialWorkspaceFingerprint?: string | null;
}

export interface DurableAgentRun {
  id: string;
  chatId: string;
  projectId: string;
  goal: string;
  mode: string;
  workflowKind: "durable";
  status: DurableRunStatus;
  provider: string | null;
  modelId: string | null;
  modelSettings: DurableModelSettings | null;
  loopLimits: DurableLoopLimits | null;
  promptVersion: string | null;
  toolDefsHash: string | null;
  contextSnapshot: string | null;
  workspaceFingerprint: string | null;
  reportedWorkspaceFingerprint: string | null;
  summary: string | null;
  error: string | null;
  errorCode: string | null;
  stepCount: number;
  leaseOwner: string | null;
  leaseEpoch: number;
  leaseExpiresAt: number | null;
  runVersion: number;
  checkpointSeq: number;
  cancelRequestedAt: number | null;
  plan: unknown;
  stepsUsed: number;
  nonFinalFailures: number;
  parseFailures: number;
  planRecoveryFailures: number;
  planRecorded: boolean;
  toolCallsUsed: number;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface LeaseToken {
  runId: string;
  leaseOwner: string;
  leaseEpoch: number;
  runVersion: number;
  leaseExpiresAt: number;
}

export interface DurableModelAttempt {
  id: string;
  runId: string;
  modelTurnIndex: number;
  attemptNumber: number;
  retryOfAttemptId: string | null;
  status: "in_flight" | "succeeded" | "failed" | "unknown" | "cancelled";
  clientRequestId: string;
  providerRequestId: string | null;
  requestHash: string;
  response: unknown;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
}

export interface DurableModelAllocation {
  attempt: DurableModelAttempt;
  leaseToken: LeaseToken;
}

export interface DurableCheckpoint {
  runId: string;
  seq: number;
  checkpointKind: "model_response";
  modelTurnIndex: number;
  modelRequestId: string;
  assistantMessageId: string | null;
  responseOutcome: DurableResponseOutcome | "tool_budget_exhausted";
  stateAfter: DurableCheckpointStateAfter;
  toolCallCount: number;
  responseExcerpt: string;
  errorCode: string | null;
  precommittedResults: Record<string, unknown> | null;
  createdAt: number;
}

export interface DurableToolCallInput {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface DurableJsonActionInput {
  action: "plan" | "tool" | "finish";
  toolName?: string;
  toolInput?: Record<string, unknown>;
  planSteps?: string[];
  summary?: string;
}

export interface CommitModelResponseInput {
  token: LeaseToken;
  modelRequestId: string;
  responseOutcome: DurableResponseOutcome;
  responseExcerpt: string;
  providerRequestId?: string | null;
  toolCalls?: DurableToolCallInput[];
  jsonAction?: DurableJsonActionInput | null;
  jsonInvocationKind?: "plan" | "tool" | "finish" | null;
  parseError?: string | null;
  cutOff?: boolean;
}

export interface DurableCommitResult {
  run: DurableAgentRun;
  attempt: DurableModelAttempt;
  checkpoint: DurableCheckpoint;
  leaseToken: LeaseToken | null;
  precommittedResults: Record<string, unknown> | null;
}

export interface DurableToolCallConsumption {
  run: DurableAgentRun;
  leaseToken: LeaseToken;
}

export interface DurableOperationSummary {
  id: string;
  runId: string;
  modelRequestId: string;
  checkpointSeq: number;
  modelTurnIndex: number;
  originKind: "native_tool_call" | "json_fallback_action";
  toolCallId: string | null;
  actionIndex: number;
  toolName: "create_file" | "edit_file" | "apply_patch" | "delete_file";
  changeKind: "create" | "modify" | "delete";
  relativePath: string;
  decisionState: "pending" | "approved" | "rejected" | "cancelled";
  executionState:
    | "not_started"
    | "claimed"
    | "applying_or_starting"
    | "running"
    | "succeeded"
    | "failed"
    | "unknown"
    | "not_required";
  claimedAt: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  /** When the person took the applied change back. */
  undoneAt?: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  runVersion: number;
  createdAt: number;
  updatedAt: number;
}

export interface DurableOperationDetail {
  summary: DurableOperationSummary;
  baseHash: string | null;
  baseContent: string | null;
  proposedContent: string | null;
  proposedHash: string | null;
  patchText: string | null;
  result: Record<string, unknown> | null;
}

export interface DurableOperationExecutionResult {
  operation: DurableOperationDetail;
  applied: boolean;
  outcome: "succeeded" | "failed" | "unknown";
  errorCode: string | null;
  error: string | null;
}

export type DurableTranscriptRole = "assistant" | "tool" | "user";
export type DurableTranscriptResultState = "provisional" | "final";

export interface DurableTranscriptToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface DurableTranscriptMessage {
  id: string;
  role: DurableTranscriptRole;
  content: string;
  synthetic: boolean;
  toolCalls: DurableTranscriptToolCall[] | null;
  toolCallId: string | null;
  toolName: string | null;
  resultState: DurableTranscriptResultState | null;
}

export interface DurableResumeResult {
  run: DurableAgentRun;
  leaseToken: LeaseToken;
  attempt: DurableModelAttempt;
}

export type DurableCommandOriginKind = "native_tool_call" | "json_fallback_action";
export type DurableCommandRiskLevel = "low" | "medium" | "high";
export type DurableCommandDecisionState = "pending" | "approved" | "rejected" | "cancelled";
export type DurableCommandExecutionState =
  | "not_started"
  | "claimed"
  | "starting"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "timed_out"
  | "unknown"
  | "not_required";
export type DurableCommandVerificationState = "not_required" | "required" | "verified";
export type DurableCommandVerificationOutcome =
  "completed" | "not_applied" | "partial" | "unresolved";
export type DurableCommandKind = "test" | "build" | "lint" | "typecheck" | "format" | "unknown";
export type DurableConfidence = "high" | "medium" | "low";
export type DurableEvidenceKind =
  "observed_exit" | "timed_out" | "cancelled" | "unknown" | "user_attested";
export type DurableFingerprintCoverage = "bounded" | "unavailable";
export type DurableFreshness = "fresh" | "stale" | "unknown";
export type DurableCompletionKind =
  "unverified" | "execution_confirmed" | "partially_verified" | "verification_confirmed";
export type DurableVerificationStatus =
  "none" | "passed" | "failed" | "stale" | "partial" | "unverified";

export interface VerificationReceipt {
  commandId: string;
  runId: string;
  modelRequestId: string;
  checkpointSeq: number;
  modelTurnIndex: number;
  toolCallId?: string | null;
  originKind: DurableCommandOriginKind;
  executionAttemptId?: string | null;
  commandDisplay: string;
  cwdRelative: string;
  riskLevel: DurableCommandRiskLevel;
  timeoutSeconds: number;
  kind: DurableCommandKind;
  kindConfidence: DurableConfidence;
  executionState: DurableCommandExecutionState;
  exitCode: number | null;
  terminationConfirmed: boolean;
  cancelled: boolean;
  timedOut: boolean;
  startedAt: number | null;
  finishedAt: number | null;
  durationMs: number | null;
  stdoutChars: number;
  stderrChars: number;
  stdoutTruncated: boolean;
  stderrTruncated: boolean;
  stdoutHead: string;
  stdoutTail: string;
  stderrHead: string;
  stderrTail: string;
  omittedOutput: boolean;
  outputPreviewVersion: string;
  parser: ParsedTestSummary | null;
  fingerprintBefore: string | null;
  fingerprintAfter: string | null;
  fingerprintCoverage: DurableFingerprintCoverage;
  freshness: DurableFreshness;
  staleReasons: string[];
  evidenceKind: DurableEvidenceKind;
}

export interface CompletionExecutionSummary {
  succeededOperations: number;
  failedOperations: number;
  rejectedOperations: number;
  unknownOperations: number;
  succeededCommands: number;
  failedCommands: number;
  rejectedCommands: number;
  timedOutCommands: number;
  cancelledCommands: number;
  unknownCommands: number;
  attestedCommands: number;
}

export interface CompletionVerificationResult {
  commandId: string;
  commandDisplay: string;
  kind: DurableCommandKind;
  kindConfidence: DurableConfidence;
  executionState: DurableCommandExecutionState;
  exitCode: number | null;
  evidenceKind: DurableEvidenceKind;
  parser: ParsedTestSummary | null;
  freshness: DurableFreshness;
  staleReasons: string[];
  finishedAt: number | null;
}

export interface CompletionAssessment {
  kind: DurableCompletionKind;
  reportedSummary: string;
  executionSummary: CompletionExecutionSummary;
  verificationResults: CompletionVerificationResult[];
  staleReasons: string[];
  blockers: string[];
  assessedAt: number;
  runVersion: number;
  checkpointSeq: number;
  workspaceFingerprintAtAssessment: string | null;
  fingerprintCoverage: DurableFingerprintCoverage;
}

export interface VerificationSummary {
  status: DurableVerificationStatus;
  receipts: VerificationReceipt[];
  currentReceipt: VerificationReceipt | null;
  staleReasons: string[];
}

export interface DurableCommandSummary {
  id: string;
  runId: string;
  modelRequestId: string;
  checkpointSeq: number;
  modelTurnIndex: number;
  originKind: DurableCommandOriginKind;
  toolCallId: string | null;
  actionIndex: number;
  program: string;
  arguments: string[];
  displayCommand: string;
  /** Set when this is a tool call to an MCP server and not a command. */
  mcp?: { server: string; tool: string; arguments: string } | null;
  /** Set when this reads a page on the web. A long page is read on from `start`. */
  page?: { address: string; start: number } | null;
  cwdRelative: string;
  reason: string | null;
  riskLevel: DurableCommandRiskLevel;
  timeoutSeconds: number;
  decisionState: DurableCommandDecisionState;
  executionState: DurableCommandExecutionState;
  executionAttemptId: string | null;
  claimedAt: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  cancelRequestedAt: number | null;
  exitCode: number | null;
  outputTruncated: boolean;
  stdout: string | null;
  stderr: string | null;
  unknownReason: string | null;
  acknowledgedAt: number | null;
  verificationState: DurableCommandVerificationState;
  verificationOutcome: DurableCommandVerificationOutcome | null;
  verificationFingerprint: string | null;
  preExecutionFingerprint: string | null;
  verificationNote: string | null;
  verifiedAt: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  runVersion: number;
  createdAt: number;
  updatedAt: number;
}

export interface DurableCommandDetail {
  summary: DurableCommandSummary;
  result: Record<string, unknown> | null;
}

export interface PlanRevision {
  seq: number;
  recordedAt: number;
  steps: string[];
  replaced: boolean;
}

export interface TimelineItem {
  id: string;
  kind: "plan" | "checkpoint" | "tool" | "file_operation" | "command" | "status";
  title: string;
  detail: string | null;
  status: "info" | "pending" | "ok" | "warning" | "error";
  timestamp: number;
}

export interface CheckpointSummary {
  seq: number;
  modelTurnIndex: number;
  stateAfter: string;
  toolCallCount: number;
  createdAt: number;
}

export interface PendingSummary {
  pendingApprovals: number;
  pendingExecutions: number;
  unknownCount: number;
  interrupted: boolean;
}

export interface DurableRunTimeline {
  run: DurableAgentRun;
  plan: string[] | null;
  planRevisions: PlanRevision[];
  checkpoints: CheckpointSummary[];
  activity: TimelineItem[];
  pending: PendingSummary;
  limits: DurableLoopLimits | null;
  completion: CompletionAssessment | null;
  verification: VerificationSummary;
}

export interface DurableAttentionSummary {
  chatId: string;
  runId: string;
  status: string;
  pendingApprovals: number;
  pendingExecutions: number;
  unknownCount: number;
  interrupted: boolean;
  updatedAt: number;
}
