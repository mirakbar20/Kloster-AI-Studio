import { useEffect, useId, useMemo, useState } from "react";
import { CommandReview } from "@/components/commands/command-review";
import { commandTexts, RemoteReview } from "@/components/durable/mcp-call-review";
import { ActionButton } from "@/components/durable/action-button";
import { CommandTestSummary } from "@/components/durable/command-test-summary";
import {
  DURABLE_COMMANDS_SECTION_ID,
  ReceiptEvidence,
} from "@/components/durable/durable-verification-section";
import {
  parserTestSummary,
  receiptHasGreenEligibleEvidence,
  sortReceiptsLatestFirst,
} from "@/components/durable/evidence";
import { commandState, recordedProblem, TONE_CLASS } from "@/components/durable/item-state";
import { PanelItemList, PanelMessage, PanelSection } from "@/components/durable/panel-section";
import { resultText } from "@/components/durable/result-text";
import { UnknownCommand } from "@/components/durable/unknown-command";
import {
  commandDisplayText,
  isTerminalDurableRunStatus,
  normalized,
  RUNNING_EXECUTION_STATES,
} from "@/components/durable/workflow-state";
import { TextPreview } from "@/components/ui/text-preview";
import { useCommandActions, type CommandAction } from "@/hooks/use-durable-decisions";
import { useDurableCommandDetail } from "@/hooks/use-durable-workflow";
import { useT } from "@/i18n";
import { labelFor } from "@/i18n/label";
import { parseTestSummary } from "@/lib/test-summary";
import type {
  DurableAgentRun,
  DurableCommandSummary,
  VerificationReceipt,
  VerificationSummary,
} from "@/types/durable-agent";

function findReceipt(
  verification: VerificationSummary | null,
  commandId: string,
): VerificationReceipt | null {
  if (verification?.currentReceipt?.commandId === commandId) {
    return verification.currentReceipt;
  }

  return (
    sortReceiptsLatestFirst(verification?.receipts ?? []).find(
      (receipt) => receipt.commandId === commandId,
    ) ?? null
  );
}

interface CommandsSectionProps {
  run: DurableAgentRun;
  commands: DurableCommandSummary[];
  verification: VerificationSummary | null;
  isLoading: boolean;
  errorMessage: string | null;
}

export function CommandsSection({
  run,
  commands,
  verification,
  isLoading,
  errorMessage,
}: CommandsSectionProps) {
  const { run: runText, workflow } = useT();
  const t = workflow.commands;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = commands.find((command) => command.id === selectedId) ?? commands[0] ?? null;

  return (
    <PanelSection id={DURABLE_COMMANDS_SECTION_ID} title={t.title}>
      {isLoading ? <p className="text-ink-subtle">{t.loading}</p> : null}
      <PanelMessage tone="error">{errorMessage}</PanelMessage>
      {!isLoading && !errorMessage && commands.length === 0 ? (
        <p className="text-ink-subtle">{t.none}</p>
      ) : null}
      {commands.length > 0 ? (
        <PanelItemList
          label={t.list}
          selectedId={selected?.id ?? null}
          onSelect={setSelectedId}
          items={commands.map((command) => {
            const state = commandState(command, runText);
            return {
              id: command.id,
              title: commandDisplayText(command),
              state: (
                // Green is for proven checks, and those are shown under Checks.
                <span className={TONE_CLASS[state.tone === "success" ? "neutral" : state.tone]}>
                  {state.label}
                </span>
              ),
            };
          })}
        />
      ) : null}
      {selected ? (
        <CommandDetail
          key={selected.id}
          run={run}
          command={selected}
          receipt={findReceipt(verification, selected.id)}
          staleReasons={verification?.staleReasons}
        />
      ) : null}
    </PanelSection>
  );
}

interface CommandDetailProps {
  run: DurableAgentRun;
  command: DurableCommandSummary;
  receipt: VerificationReceipt | null;
  staleReasons?: readonly string[];
}

function CommandDetail({ run, command, receipt, staleReasons }: CommandDetailProps) {
  const messages = useT();
  const { common, run: runText, workflow } = messages;
  const texts = commandTexts(messages, command);
  const t = workflow.commands;
  const cancelNoteId = useId();
  const detailQuery = useDurableCommandDetail(command.id);
  const { busy, error, notice, perform, reset, verify } = useCommandActions(run);

  useEffect(reset, [reset, command.id]);

  const act = (action: CommandAction) => void perform(action, command);
  const open = !isTerminalDurableRunStatus(run.status);
  const decision = normalized(command.decisionState);
  const execution = normalized(command.executionState);
  const running = execution !== null && RUNNING_EXECUTION_STATES.has(execution);
  const waitingToRun = decision === "approved" && execution === "not_started";
  const reason = normalized(command.reason);
  const recordedError = recordedProblem(command);
  const detail = detailQuery.data;
  const stdout = normalized(detail?.summary.stdout) ?? normalized(command.stdout);
  const stderr = normalized(detail?.summary.stderr) ?? normalized(command.stderr);
  const outputCut = detail?.summary.outputTruncated ?? command.outputTruncated;
  const result = resultText(detail?.result);
  const parser = receipt?.parser ?? null;
  const tests = useMemo(() => {
    if (receipt) {
      return parser ? parserTestSummary(parser) : null;
    }

    return running
      ? null
      : (parseTestSummary(stdout) ?? (result ? parseTestSummary(result) : null));
  }, [parser, receipt, result, running, stdout]);

  const remote = Boolean(command.mcp || command.page);

  return (
    <div role="group" aria-label={commandDisplayText(command)} className="space-y-3">
      {decision === "pending" ? (
        remote ? (
          <RemoteReview command={command} />
        ) : (
          <CommandReview program={command.program} commandArguments={command.arguments} />
        )
      ) : (
        <p className="break-all font-mono text-xs leading-5 text-foreground">
          {commandDisplayText(command)}
        </p>
      )}
      <p className="break-words">
        {[
          remote ? null : runText.folder(normalized(command.cwdRelative) ?? "."),
          remote ? null : labelFor(runText.risk, normalized(command.riskLevel)),
          runText.stopsAfter(command.timeoutSeconds),
        ]
          .filter(Boolean)
          .join(", ")}
      </p>
      <p className="break-words">{reason ? runText.reason(reason) : t.noReason}</p>
      {receipt ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <ReceiptEvidence receipt={receipt} extraStaleReasons={staleReasons} />
        </div>
      ) : null}
      {decision === "pending" ? (
        <p>
          {texts.reach} {texts.asks}
        </p>
      ) : null}
      {waitingToRun ? <p>{texts.reach}</p> : null}

      <div className="flex flex-wrap items-center gap-2 empty:hidden">
        {open && decision === "pending" ? (
          <ActionButton
            key="approve"
            variant="decision"
            size="sm"
            disabled={busy}
            onAct={() => act("approve")}
          >
            {texts.approve}
          </ActionButton>
        ) : null}
        {open && waitingToRun ? (
          <ActionButton
            key="execute"
            variant="decision"
            size="sm"
            disabled={busy}
            onAct={() => act("execute")}
          >
            {texts.run}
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
            {runText.reject}
          </ActionButton>
        ) : null}
        {waitingToRun || (decision === "approved" && running) ? (
          <ActionButton
            key="cancel"
            variant="secondary"
            size="sm"
            disabled={busy}
            aria-describedby={running ? cancelNoteId : undefined}
            onAct={() => act("cancel")}
          >
            {running ? (remote ? texts.stop : t.cancel) : runText.doNotRun}
          </ActionButton>
        ) : null}
        {busy ? <span className="text-ink-subtle">{common.working}</span> : null}
      </div>
      {running ? (
        <p id={cancelNoteId} className="text-ink-subtle">
          {remote ? null : t.cancelNote} {texts.stopNote}
        </p>
      ) : null}

      {execution === "unknown" ? (
        <UnknownCommand
          command={command}
          busy={busy}
          onAcknowledge={() => act("acknowledge")}
          onRecord={(outcome, note) => verify(command, outcome, note)}
        />
      ) : null}

      <PanelMessage tone="error">{error}</PanelMessage>
      <PanelMessage tone="notice">{notice}</PanelMessage>
      {recordedError !== error ? <PanelMessage tone="error">{recordedError}</PanelMessage> : null}

      {tests ? (
        <CommandTestSummary
          summary={tests}
          truncated={Boolean(outputCut) || Boolean(parser?.truncatedInput)}
          uncertain={parser?.confidence === "low"}
          evidenceSafe={receiptHasGreenEligibleEvidence(receipt)}
        />
      ) : null}
      {stdout ? <TextPreview label={t.output} content={stdout} /> : null}
      {stderr ? <TextPreview label={t.errors} content={stderr} tone="danger" /> : null}
      {outputCut ? <p className="text-warning">{t.cut}</p> : null}
      {result ? <TextPreview label={workflow.result} content={result} /> : null}
    </div>
  );
}
