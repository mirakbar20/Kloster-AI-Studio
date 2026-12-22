import {
  Check,
  ChevronDown,
  FileDiff,
  Loader2,
  Play,
  RefreshCw,
  Square,
  Terminal,
  X,
} from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { buildDiff } from "@/components/changes/diff-rows";
import { ActionButton } from "@/components/durable/action-button";
import { CommandReview } from "@/components/commands/command-review";
import { OperationPreview } from "@/components/durable/operation-preview";
import {
  commandBlockKind,
  commandDisplayText,
  formatErrorSummary,
  isTerminalDurableRunStatus,
  normalized,
  operationBlockKind,
} from "@/components/durable/workflow-state";
import { Button } from "@/components/ui/button";
import { useCommandActions, useFileOperationActions } from "@/hooks/use-durable-decisions";
import { useDurableOperationDetail } from "@/hooks/use-durable-workflow";
import { cn } from "@/lib/utils";
import { toErrorMessage } from "@/services/tauri";
import type {
  DurableAgentRun,
  DurableCommandSummary,
  DurableOperationSummary,
} from "@/types/durable-agent";

interface ItemState {
  label: string;
  tone: "decision" | "danger" | "warning" | "success" | "neutral";
}

const TONE_CLASS: Record<ItemState["tone"], string> = {
  decision: "text-foreground",
  danger: "text-danger",
  warning: "text-warning",
  success: "text-success",
  neutral: "text-ink-subtle",
};

function fileState(operation: DurableOperationSummary): ItemState {
  switch (operationBlockKind(operation)) {
    case "pending":
      return { label: "Needs your decision", tone: "decision" };
    case "notExecuted":
      return { label: "Approved, not applied", tone: "decision" };
    case "running":
      return { label: "Applying…", tone: "neutral" };
    case "unknown":
      return { label: "Outcome unknown", tone: "warning" };
    default:
      break;
  }

  if (operation.executionState === "succeeded") {
    return { label: "Applied", tone: "success" };
  }

  if (operation.executionState === "failed") {
    return { label: "Failed", tone: "danger" };
  }

  return {
    label: operation.decisionState === "rejected" ? "Rejected" : "Cancelled",
    tone: "neutral",
  };
}

function commandState(command: DurableCommandSummary): ItemState {
  switch (commandBlockKind(command)) {
    case "pending":
      return { label: "Needs your decision", tone: "decision" };
    case "notExecuted":
      return { label: "Approved, not run", tone: "decision" };
    case "running":
      return { label: "Running…", tone: "neutral" };
    case "unknownUnacknowledged":
    case "unknownVerificationRequired":
    case "unknownBlocked":
      return { label: "Outcome unknown", tone: "warning" };
    default:
      break;
  }

  const exit = typeof command.exitCode === "number" ? ` · exit ${command.exitCode}` : "";

  switch (command.executionState) {
    case "succeeded":
      return { label: `Finished${exit}`, tone: "success" };
    case "failed":
      return { label: `Failed${exit}`, tone: "danger" };
    case "timed_out":
      return { label: "Timed out", tone: "danger" };
    case "unknown":
      return { label: "Outcome recorded by you", tone: "neutral" };
    default:
      return {
        label: command.decisionState === "rejected" ? "Rejected" : "Cancelled",
        tone: "neutral",
      };
  }
}

interface DecisionRowProps {
  icon: ReactNode;
  title: string;
  state: ItemState;
  counts?: { added: number; removed: number } | null;
  error: string | null;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function DecisionRow({
  icon,
  title,
  state,
  counts,
  error,
  open,
  onToggle,
  children,
}: DecisionRowProps) {
  const contentId = useId();

  return (
    <>
      <button
        type="button"
        data-decision-toggle
        aria-expanded={open}
        aria-controls={contentId}
        onClick={onToggle}
        className="flex min-h-11 w-full items-center gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-offset-[-2px]"
      >
        {icon}
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground" title={title}>
          {title}
        </span>
        {counts ? (
          <span className="shrink-0 font-mono text-xs tabular-nums">
            <span className="text-success">+{counts.added}</span>{" "}
            <span className="text-danger">−{counts.removed}</span>
          </span>
        ) : null}
        <span className={cn("flex shrink-0 items-center gap-1.5 text-xs", TONE_CLASS[state.tone])}>
          {state.tone === "decision" ? (
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
          ) : null}
          {state.label}
        </span>
        <ChevronDown
          className={cn("size-3.5 shrink-0 text-ink-subtle", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>
      {error ? (
        <p
          className="whitespace-pre-wrap break-words px-4 pb-3 text-xs leading-5 text-danger"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      <div id={contentId} hidden={!open}>
        {open ? children : null}
      </div>
    </>
  );
}

function ActionBar({
  busy,
  note,
  children,
}: {
  busy: boolean;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
      {children}
      {busy ? (
        <span className="inline-flex items-center gap-1.5 text-xs text-ink-subtle">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Working…
        </span>
      ) : note ? (
        <span className="text-xs leading-5 text-ink-subtle sm:ml-auto">{note}</span>
      ) : null}
    </div>
  );
}

/** The pressed button is replaced by the next step, so keyboard focus returns to the row. */
function useRowFocus() {
  const rowRef = useRef<HTMLLIElement | null>(null);

  const keepFocus = () => {
    const active = document.activeElement;

    if (!active || active === document.body || rowRef.current?.contains(active)) {
      rowRef.current
        ?.querySelector<HTMLElement>("[data-decision-toggle]")
        ?.focus({ preventScroll: true });
    }
  };

  return { rowRef, keepFocus };
}

const FILE_LABELS = {
  create: { approve: "Approve new file", apply: "Create file" },
  modify: { approve: "Approve change", apply: "Apply change" },
  delete: { approve: "Approve deletion", apply: "Delete file" },
} as const;

interface ItemProps {
  run: DurableAgentRun;
  open: boolean;
  onToggle: () => void;
  onSettled: () => void;
}

function FileDecision({
  run,
  operation,
  open,
  onToggle,
  onSettled,
}: ItemProps & { operation: DurableOperationSummary }) {
  const { busy, error, perform } = useFileOperationActions(run);
  const { rowRef, keepFocus } = useRowFocus();
  const detailQuery = useDurableOperationDetail(open ? operation.id : null);
  const detail = open ? detailQuery.data : undefined;
  const counts = detail ? buildDiff(detail.baseContent, detail.proposedContent) : null;
  const kind = operationBlockKind(operation);
  const terminal = isTerminalDurableRunStatus(run.status);
  const labels = FILE_LABELS[operation.changeKind] ?? FILE_LABELS.modify;
  const recordedError = formatErrorSummary(operation.errorCode, operation.errorMessage);

  const act = async (action: "approve" | "reject" | "execute" | "cancel" | "reconcile") => {
    const done = await perform(action, operation);
    keepFocus();

    if (done && action !== "approve") {
      onSettled();
    }
  };

  return (
    <li ref={rowRef}>
      <DecisionRow
        icon={<FileDiff className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />}
        title={operation.relativePath}
        state={fileState(operation)}
        counts={counts}
        error={error ?? recordedError}
        open={open}
        onToggle={onToggle}
      >
        {detailQuery.isPending ? (
          <p className="border-t border-line px-4 py-3 text-xs text-ink-subtle">Loading change…</p>
        ) : null}
        {detailQuery.isError ? (
          <p className="border-t border-line px-4 py-3 text-xs text-danger" role="alert">
            {toErrorMessage(detailQuery.error)}
          </p>
        ) : null}
        {detail ? (
          <OperationPreview
            detail={detail}
            relativePath={operation.relativePath}
            changeKind={operation.changeKind}
            className="border-t border-line"
            hideHeader
          />
        ) : null}

        {kind === "pending" ? (
          <ActionBar busy={busy} note="The file stays as it is until you approve and apply this.">
            {terminal ? null : (
              <ActionButton
                key="approve"
                variant="decision"
                disabled={busy || !detail}
                onAct={() => void act("approve")}
              >
                <Check aria-hidden="true" />
                {labels.approve}
              </ActionButton>
            )}
            <ActionButton
              key="reject"
              variant="secondary"
              disabled={busy}
              onAct={() => void act("reject")}
            >
              <X aria-hidden="true" />
              Reject
            </ActionButton>
          </ActionBar>
        ) : null}

        {kind === "notExecuted" ? (
          <ActionBar busy={busy} note="Approved. The file has not been changed yet.">
            {terminal ? null : (
              <ActionButton
                key="execute"
                variant="decision"
                disabled={busy || !detail}
                onAct={() => void act("execute")}
              >
                <Play aria-hidden="true" />
                {labels.apply}
              </ActionButton>
            )}
            <ActionButton
              key="cancel"
              variant="secondary"
              disabled={busy}
              onAct={() => void act("cancel")}
            >
              <X aria-hidden="true" />
              Do not apply
            </ActionButton>
          </ActionBar>
        ) : null}

        {kind === "unknown" ? (
          <ActionBar
            busy={busy}
            note="The file may or may not have changed. Check it before you continue."
          >
            <ActionButton
              key="reconcile"
              variant="decision"
              disabled={busy}
              onAct={() => void act("reconcile")}
            >
              <RefreshCw aria-hidden="true" />
              Check the file
            </ActionButton>
          </ActionBar>
        ) : null}
      </DecisionRow>
    </li>
  );
}

function CommandDecision({
  run,
  command,
  open,
  onToggle,
  onSettled,
  onOpenWorkflow,
}: ItemProps & { command: DurableCommandSummary; onOpenWorkflow?: () => void }) {
  const { busy, error, perform } = useCommandActions(run);
  const { rowRef, keepFocus } = useRowFocus();
  const kind = commandBlockKind(command);
  const terminal = isTerminalDurableRunStatus(run.status);
  const reason = normalized(command.reason);
  const recordedError =
    command.errorCode === "command_cancelled"
      ? null
      : formatErrorSummary(command.errorCode, command.errorMessage);

  const act = async (action: "approve" | "reject" | "execute" | "cancel") => {
    const done = await perform(action, command);
    keepFocus();

    if (done && action !== "approve") {
      onSettled();
    }
  };

  return (
    <li ref={rowRef}>
      <DecisionRow
        icon={<Terminal className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />}
        title={commandDisplayText(command)}
        state={commandState(command)}
        error={error ?? recordedError}
        open={open}
        onToggle={onToggle}
      >
        <div className="space-y-2 border-t border-line px-4 py-3 text-xs leading-5 text-ink-muted">
          {kind === "pending" ? (
            <CommandReview program={command.program} commandArguments={command.arguments} />
          ) : null}
          {reason ? <p className="break-words">Reason: {reason}</p> : null}
          <p className="text-ink-subtle">
            Folder {normalized(command.cwdRelative) ?? "."} · {command.riskLevel} risk · stops after{" "}
            {command.timeoutSeconds} s
          </p>
          {kind === "pending" || kind === "notExecuted" ? (
            <p>
              Commands are not sandboxed: this one can reach files and the network outside the
              project. Approving opens a system confirmation, and nothing runs until you press Run
              command.
            </p>
          ) : null}
        </div>

        {kind === "pending" ? (
          <ActionBar busy={busy}>
            {terminal ? null : (
              <ActionButton
                key="approve"
                variant="decision"
                disabled={busy}
                onAct={() => void act("approve")}
              >
                <Check aria-hidden="true" />
                Approve command
              </ActionButton>
            )}
            <ActionButton
              key="reject"
              variant="secondary"
              disabled={busy}
              onAct={() => void act("reject")}
            >
              <X aria-hidden="true" />
              Reject
            </ActionButton>
          </ActionBar>
        ) : null}

        {kind === "notExecuted" ? (
          <ActionBar busy={busy} note="Approved. The command has not run yet.">
            {terminal ? null : (
              <ActionButton
                key="execute"
                variant="decision"
                disabled={busy}
                onAct={() => void act("execute")}
              >
                <Play aria-hidden="true" />
                Run command
              </ActionButton>
            )}
            <ActionButton
              key="cancel"
              variant="secondary"
              disabled={busy}
              onAct={() => void act("cancel")}
            >
              <X aria-hidden="true" />
              Do not run
            </ActionButton>
          </ActionBar>
        ) : null}

        {kind === "running" ? (
          <ActionBar busy={busy} note="Stopping is confirmed only once the command has ended.">
            <ActionButton
              key="stop"
              variant="secondary"
              disabled={busy}
              onAct={() => void act("cancel")}
            >
              <Square aria-hidden="true" />
              Stop command
            </ActionButton>
          </ActionBar>
        ) : null}

        {kind?.startsWith("unknown") ? (
          <ActionBar
            busy={busy}
            note="The command may have run. Record what happened before you continue."
          >
            <Button key="verify" variant="decision" onClick={onOpenWorkflow}>
              Record the outcome
            </Button>
          </ActionBar>
        ) : null}

        {kind === null && onOpenWorkflow ? (
          <ActionBar busy={false}>
            <Button key="output" variant="secondary" size="sm" onClick={onOpenWorkflow}>
              See output
            </Button>
          </ActionBar>
        ) : null}
      </DecisionRow>
    </li>
  );
}

type DecisionItem =
  | { id: string; createdAt: number; actionable: boolean; operation: DurableOperationSummary }
  | { id: string; createdAt: number; actionable: boolean; command: DurableCommandSummary };

const MAX_SETTLED_ROWS = 3;

interface RunDecisionsProps {
  run: DurableAgentRun;
  operations: DurableOperationSummary[];
  commands: DurableCommandSummary[];
  onOpenWorkflow?: () => void;
}

/**
 * Every file change and command of a run in one card. The first one that needs the user is open,
 * and the next one opens when it is settled.
 */
export function RunDecisions({ run, operations, commands, onOpenWorkflow }: RunDecisionsProps) {
  const [chosenId, setChosenId] = useState<string | null | undefined>(undefined);
  const [settledShown, setSettledShown] = useState(false);
  const items: DecisionItem[] = [
    ...operations.map((operation) => ({
      id: operation.id,
      createdAt: operation.createdAt,
      actionable: operationBlockKind(operation) !== null,
      operation,
    })),
    ...commands.map((command) => ({
      id: command.id,
      createdAt: command.createdAt,
      actionable: commandBlockKind(command) !== null,
      command,
    })),
  ].sort((left, right) => left.createdAt - right.createdAt);

  if (items.length === 0) {
    return null;
  }

  const settledCount = items.filter((item) => !item.actionable).length;
  const foldSettled = settledCount > MAX_SETTLED_ROWS && !settledShown;
  const visible = foldSettled ? items.filter((item) => item.actionable) : items;
  const openId =
    chosenId === undefined ? (items.find((item) => item.actionable)?.id ?? null) : chosenId;

  return (
    <ul
      aria-label="Changes and commands"
      className="divide-y divide-line overflow-hidden rounded-xl border border-line-strong bg-surface"
    >
      {foldSettled ? (
        <li>
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setSettledShown(true)}
            className="flex min-h-11 w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs text-ink-muted transition-colors hover:bg-white/[0.03] hover:text-foreground focus-visible:outline-offset-[-2px]"
          >
            <span className="flex-1">Show {settledCount} finished changes and commands</span>
            <ChevronDown className="size-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
          </button>
        </li>
      ) : null}
      {visible.map((item) => {
        const shared = {
          run,
          open: item.id === openId,
          onToggle: () => setChosenId(item.id === openId ? null : item.id),
          onSettled: () => setChosenId(undefined),
        };

        return "operation" in item ? (
          <FileDecision key={item.id} operation={item.operation} {...shared} />
        ) : (
          <CommandDecision
            key={item.id}
            command={item.command}
            onOpenWorkflow={onOpenWorkflow}
            {...shared}
          />
        );
      })}
    </ul>
  );
}
