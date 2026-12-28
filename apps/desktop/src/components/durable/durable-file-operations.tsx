import { useEffect, useState } from "react";
import { ActionButton } from "@/components/durable/action-button";
import { canUndo, fileState, recordedProblem, TONE_CLASS } from "@/components/durable/item-state";
import { OperationPreview } from "@/components/durable/operation-preview";
import { PanelItemList, PanelMessage, PanelSection } from "@/components/durable/panel-section";
import { resultText } from "@/components/durable/result-text";
import { isTerminalDurableRunStatus, normalized } from "@/components/durable/workflow-state";
import { TextPreview } from "@/components/ui/text-preview";
import { useFileOperationActions, type FileOperationAction } from "@/hooks/use-durable-decisions";
import { useDurableOperationDetail } from "@/hooks/use-durable-workflow";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import type { DurableAgentRun, DurableOperationSummary } from "@/types/durable-agent";

interface FileOperationsSectionProps {
  run: DurableAgentRun;
  operations: DurableOperationSummary[];
  isLoading: boolean;
  errorMessage: string | null;
}

export function FileOperationsSection({
  run,
  operations,
  isLoading,
  errorMessage,
}: FileOperationsSectionProps) {
  const { common, run: runText, workflow } = useT();
  const t = workflow.files;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    operations.find((operation) => operation.id === selectedId) ?? operations[0] ?? null;

  return (
    <PanelSection title={t.title}>
      {isLoading ? <p className="text-ink-subtle">{t.loading}</p> : null}
      <PanelMessage tone="error">{errorMessage}</PanelMessage>
      {!isLoading && !errorMessage && operations.length === 0 ? (
        <p className="text-ink-subtle">{t.none}</p>
      ) : null}
      {operations.length > 0 ? (
        <PanelItemList
          label={t.list}
          selectedId={selected?.id ?? null}
          onSelect={setSelectedId}
          items={operations.map((operation) => {
            const state = fileState(operation, runText);
            return {
              id: operation.id,
              title: operation.relativePath || common.unknown,
              state: <span className={TONE_CLASS[state.tone]}>{state.label}</span>,
            };
          })}
        />
      ) : null}
      {selected ? <FileOperationReview key={selected.id} run={run} operation={selected} /> : null}
    </PanelSection>
  );
}

function FileOperationReview({
  run,
  operation,
}: {
  run: DurableAgentRun;
  operation: DurableOperationSummary;
}) {
  const { common, run: t, workflow } = useT();
  const detailQuery = useDurableOperationDetail(operation.id);
  const { busy, error, notice, perform, reset } = useFileOperationActions(run);

  useEffect(reset, [reset, operation.id]);

  const act = (action: FileOperationAction) => void perform(action, operation);
  const open = !isTerminalDurableRunStatus(run.status);
  const decision = normalized(operation.decisionState);
  const execution = normalized(operation.executionState);
  const waitingToWrite = decision === "approved" && execution === "not_started";
  const detail = detailQuery.data;
  const change = normalized(detail?.summary.changeKind) ?? normalized(operation.changeKind);
  const changeKind = change === "create" || change === "delete" ? change : "modify";
  const recordedError = recordedProblem(operation);
  const result = resultText(detail?.result);

  return (
    <div role="group" aria-label={operation.relativePath} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 empty:hidden">
        {open && decision === "pending" ? (
          <ActionButton
            key="approve"
            variant="decision"
            size="sm"
            disabled={busy || !detail}
            onAct={() => act("approve")}
          >
            {t.approve[changeKind]}
          </ActionButton>
        ) : null}
        {open && waitingToWrite ? (
          <ActionButton
            key="execute"
            variant="decision"
            size="sm"
            disabled={busy}
            onAct={() => act("execute")}
          >
            {t.apply[changeKind]}
          </ActionButton>
        ) : null}
        {decision === "pending" ? (
          <ActionButton
            key="reject"
            variant="secondary"
            size="sm"
            disabled={busy}
            onAct={() => act("reject")}
          >
            {t.reject}
          </ActionButton>
        ) : null}
        {waitingToWrite ? (
          <ActionButton
            key="cancel"
            variant="secondary"
            size="sm"
            disabled={busy}
            onAct={() => act("cancel")}
          >
            {t.doNotApply}
          </ActionButton>
        ) : null}
        {execution === "unknown" ? (
          <ActionButton
            key="reconcile"
            variant="secondary"
            size="sm"
            disabled={busy}
            onAct={() => act("reconcile")}
          >
            {t.checkFile}
          </ActionButton>
        ) : null}
        {canUndo(operation, run.status) ? (
          <ActionButton
            key="undo"
            variant="secondary"
            size="sm"
            disabled={busy}
            onAct={() => act("undo")}
          >
            {t.undo}
          </ActionButton>
        ) : null}
        {busy ? <span className="text-ink-subtle">{common.working}</span> : null}
      </div>
      <PanelMessage tone="error">{error}</PanelMessage>
      <PanelMessage tone="notice">{notice}</PanelMessage>
      {execution === "unknown" && !error ? <p className="text-warning">{t.fileUnknown}</p> : null}
      {recordedError !== error ? <PanelMessage tone="error">{recordedError}</PanelMessage> : null}
      {detailQuery.isPending ? <p className="text-ink-subtle">{t.loadingChange}</p> : null}
      {detailQuery.isError ? (
        <PanelMessage tone="error">{describeError(detailQuery.error)}</PanelMessage>
      ) : null}
      {detail ? (
        <OperationPreview
          detail={detail}
          relativePath={operation.relativePath}
          changeKind={change}
          className="overflow-hidden rounded-lg border border-line"
        />
      ) : null}
      {result ? <TextPreview label={workflow.result} content={result} /> : null}
    </div>
  );
}
