import { useId, useMemo, useState, type ReactNode } from "react";
import { CommandsSection } from "@/components/durable/durable-commands";
import { FileOperationsSection } from "@/components/durable/durable-file-operations";
import {
  ResumeSection,
  RunControlsSection,
  type DurableWorkflowResumeResult,
} from "@/components/durable/durable-run-controls";
import { DurableVerificationSection } from "@/components/durable/durable-verification-section";
import { PanelMessage } from "@/components/durable/panel-section";
import { runHeadline } from "@/components/durable/run-headline";
import {
  canRecoverRun,
  commandBlockKind,
  isTerminalDurableRunStatus,
  operationBlockKind,
} from "@/components/durable/workflow-state";
import { useDurableRunTimeline } from "@/hooks/use-durable-run-timeline";
import { useDurableRuns, useDurableRunWorkflow } from "@/hooks/use-durable-workflow";
import { useT } from "@/i18n";
import { describeError, describeRecordedError } from "@/i18n/errors";
import { labelFor } from "@/i18n/label";
import { stoppedAtLimit } from "@/services/run-limits";
import { isDesktopRuntime } from "@/services/tauri";
import type {
  DurableAgentRun,
  DurableCommandSummary,
  DurableOperationSummary,
} from "@/types/durable-agent";

export type { DurableWorkflowResumeResult };

export interface DurableWorkflowPanelProps {
  chatId: string | null;
  onResumed?: (result: DurableWorkflowResumeResult) => void;
}

function planSteps(run: DurableAgentRun): string[] {
  return Array.isArray(run.plan)
    ? run.plan.filter(
        (step): step is string => typeof step === "string" && step.trim().length > 0,
      )
    : [];
}

/** A model request may have been sent before the run broke off, unless it simply hit its limit. */
function requestOutcomeUnknown(run: DurableAgentRun): boolean {
  return run.status === "interrupted"
    ? !stoppedAtLimit(run)
    : /unknown/i.test(`${run.error ?? ""} ${run.errorCode ?? ""}`);
}

function RunHeader({
  run,
  operations,
  commands,
  loading,
}: {
  run: DurableAgentRun;
  operations: DurableOperationSummary[];
  commands: DurableCommandSummary[];
  loading: boolean;
}) {
  const { run: t, workflow } = useT();
  const steps = planSteps(run);
  const limits = run.loopLimits;
  const error = stoppedAtLimit(run) ? null : describeRecordedError(run.errorCode, run.error);
  const lostWorker =
    canRecoverRun(run) && run.leaseExpiresAt !== null && run.leaseExpiresAt <= Date.now();

  return (
    <header className="space-y-2 pb-1 text-[0.8125rem] leading-5 text-ink-muted">
      <h2 className="break-words text-[0.9375rem] font-semibold leading-6 text-foreground">
        {run.goal}
      </h2>
      <p>{t.headline[runHeadline(run, operations, commands, loading).text]}.</p>
      <p className="text-ink-subtle">
        {workflow.used(
          limits ? `${run.stepsUsed}/${limits.maxSteps}` : String(run.stepsUsed),
          limits ? `${run.toolCallsUsed}/${limits.maxToolCalls}` : String(run.toolCallsUsed),
        )}
      </p>
      {lostWorker ? (
        <p className="text-warning" role="status">
          {workflow.restorable}
        </p>
      ) : null}
      {requestOutcomeUnknown(run) ? (
        <p className="text-warning" role="status">
          {workflow.requestUnknown}
        </p>
      ) : null}
      <PanelMessage tone="error">{error}</PanelMessage>
      {steps.length > 0 ? (
        <section aria-label={t.plan}>
          <h3 className="mt-3 text-sm font-semibold text-foreground">{t.plan}</h3>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            {steps.map((step, index) => (
              <li key={`${index}-${step}`}>{step}</li>
            ))}
          </ol>
          <p className="mt-1 text-ink-subtle">{t.planNote}</p>
        </section>
      ) : null}
    </header>
  );
}

function WaitingSummary({
  operations,
  commands,
}: {
  operations: DurableOperationSummary[];
  commands: DurableCommandSummary[];
}) {
  const t = useT().workflow.waiting;
  const kinds = [...operations.map(operationBlockKind), ...commands.map(commandBlockKind)];
  const count = (matches: (kind: string) => boolean) =>
    kinds.filter((kind) => kind !== null && matches(kind)).length;
  const approvals = count((kind) => kind === "pending");
  const executions = count((kind) => kind === "notExecuted");
  const unknown = count((kind) => kind.startsWith("unknown"));

  if (approvals + executions + unknown === 0) {
    return null;
  }

  return (
    <section
      aria-label={t.title}
      className="rounded-lg border border-accent/30 px-3 py-2.5 text-[0.8125rem] leading-5"
    >
      <h3 className="text-sm font-semibold text-foreground">{t.title}</h3>
      <ul className="mt-1 text-ink-muted">
        {approvals > 0 ? <li>{t.approvals(approvals)}</li> : null}
        {executions > 0 ? <li>{t.executions(executions)}</li> : null}
        {unknown > 0 ? <li>{t.unknown(unknown)}</li> : null}
      </ul>
    </section>
  );
}

function RunWorkflow({
  run,
  onResumed,
}: {
  run: DurableAgentRun;
  onResumed?: (result: DurableWorkflowResumeResult) => void;
}) {
  const t = useT().workflow;
  const finished = isTerminalDurableRunStatus(run.status);
  const { operations: operationsQuery, commands: commandsQuery } = useDurableRunWorkflow(
    run.id,
    !finished,
  );
  const timelineQuery = useDurableRunTimeline(run.id);
  const timeline = timelineQuery.data;
  const verification = timeline?.verification ?? null;
  const operations = operationsQuery.data ?? [];
  const commands = commandsQuery.data ?? [];
  const loading = operationsQuery.isPending || commandsQuery.isPending;
  const workflowError = operationsQuery.error ?? commandsQuery.error;
  const [result, setResult] = useState<DurableWorkflowResumeResult | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const checks = (
    <DurableVerificationSection
      completion={timeline?.completion ?? null}
      verification={verification}
      isLoading={Boolean(timelineQuery.isPending) && !timeline}
      errorMessage={timelineQuery.isError ? describeError(timelineQuery.error) : null}
    />
  );

  return (
    <div className="space-y-5">
      <RunHeader run={run} operations={operations} commands={commands} loading={loading} />
      <WaitingSummary operations={operations} commands={commands} />
      {finished ? checks : null}
      <FileOperationsSection
        run={run}
        operations={operations}
        isLoading={operationsQuery.isPending}
        errorMessage={operationsQuery.isError ? describeError(operationsQuery.error) : null}
      />
      <CommandsSection
        run={run}
        commands={commands}
        verification={verification}
        isLoading={commandsQuery.isPending}
        errorMessage={commandsQuery.isError ? describeError(commandsQuery.error) : null}
      />
      {finished ? null : checks}
      {run.status === "awaiting_operation_results" || run.status === "interrupted" ? (
        <ResumeSection
          run={run}
          operations={operations}
          commands={commands}
          isLoading={loading}
          queryError={workflowError ? describeError(workflowError) : null}
          onStart={() => {
            setResult(null);
            setResumeError(null);
          }}
          onResult={(next) => {
            setResult(next);
            onResumed?.(next);
          }}
          onError={setResumeError}
        />
      ) : null}
      {result ? (
        <div role="status" className="text-[0.8125rem] leading-5 text-ink-muted">
          <p className="text-foreground">{labelFor(t.resume.ended, result.status)}</p>
          {result.summary ? (
            <p className="whitespace-pre-wrap break-words">{result.summary}</p>
          ) : null}
        </div>
      ) : null}
      <PanelMessage tone="error">
        {resumeError ?? (result?.error ? describeRecordedError(null, result.error) : null)}
      </PanelMessage>
      <RunControlsSection run={run} />
    </div>
  );
}

function PanelEmpty({ children }: { children: ReactNode }) {
  const t = useT().workflow;

  return (
    <div className="px-1 py-2">
      <h2 className="text-[0.9375rem] font-semibold text-foreground">{t.emptyTitle}</h2>
      <p className="mt-1 text-[0.8125rem] leading-5 text-ink-muted">{children}</p>
    </div>
  );
}

/** Everything about one task: its decisions, commands, checks and controls. */
export function DurableWorkflowPanel({ chatId, onResumed }: DurableWorkflowPanelProps) {
  const { common, run: runText, workflow: t } = useT();
  const runsQuery = useDurableRuns(chatId);
  const selectId = useId();
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const runs = useMemo(
    () => [...(runsQuery.data ?? [])].sort((left, right) => right.createdAt - left.createdAt),
    [runsQuery.data],
  );

  if (!chatId) {
    return <PanelEmpty>{t.emptyNoTask}</PanelEmpty>;
  }

  if (!isDesktopRuntime()) {
    return <PanelEmpty>{common.desktopOnly}</PanelEmpty>;
  }

  if (runsQuery.isPending) {
    return <p className="text-[0.8125rem] text-ink-subtle">{t.loading}</p>;
  }

  const loadError = runsQuery.isError ? describeError(runsQuery.error) : null;

  if (runs.length === 0) {
    return (
      <>
        <PanelMessage tone="error">{loadError}</PanelMessage>
        <PanelEmpty>{t.empty}</PanelEmpty>
      </>
    );
  }

  const selectedRun = runs.find((run) => run.id === selectedRunId) ?? runs[0];

  return (
    <div className="space-y-4">
      <PanelMessage tone="error">{loadError}</PanelMessage>
      {runs.length > 1 ? (
        <div>
          <label htmlFor={selectId} className="mb-1 block text-[0.8125rem] text-ink-muted">
            {t.choose}
          </label>
          <select
            id={selectId}
            value={selectedRun.id}
            onChange={(event) => setSelectedRunId(event.target.value)}
            className="h-9 w-full rounded-md border border-line bg-white/[0.03] px-2.5 text-[0.8125rem] text-foreground focus:border-ring/50 focus:outline-none focus:ring-2 focus:ring-ring/15"
          >
            {runs.map((run) => (
              <option key={run.id} value={run.id}>
                {`${run.goal} (${labelFor(runText.status, run.status)})`}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <RunWorkflow key={selectedRun.id} run={selectedRun} onResumed={onResumed} />
    </div>
  );
}
