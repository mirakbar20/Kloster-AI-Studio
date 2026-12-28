import { ChevronDown, FileText, Globe, Loader2, Plug, SquareTerminal } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { buildDiff } from "@/components/changes/diff-rows";
import { CommandReview } from "@/components/commands/command-review";
import { ActionButton } from "@/components/durable/action-button";
import { commandTexts, RemoteReview } from "@/components/durable/mcp-call-review";
import {
  commandState,
  canUndo,
  fileState,
  recordedProblem,
  TONE_CLASS,
  type ItemState,
} from "@/components/durable/item-state";
import { OperationPreview } from "@/components/durable/operation-preview";
import {
  commandBlockKind,
  commandDisplayText,
  isTerminalDurableRunStatus,
  normalized,
  operationBlockKind,
} from "@/components/durable/workflow-state";
import { Button } from "@/components/ui/button";
import { FilePath } from "@/components/ui/file-path";
import { useCommandActions, useFileOperationActions } from "@/hooks/use-durable-decisions";
import { useDurableOperationDetail } from "@/hooks/use-durable-workflow";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { labelFor } from "@/i18n/label";
import { cn } from "@/lib/utils";
import type {
  DurableAgentRun,
  DurableCommandSummary,
  DurableOperationSummary,
} from "@/types/durable-agent";

interface DecisionRowProps {
  icon: ReactNode;
  title: string;
  titleIsPath?: boolean;
  state: ItemState;
  /** Heading of the side pane. */
  heading: string;
  summary?: string | null;
  error: string | null;
  open: boolean;
  onToggle: () => void;
  reviewPane: HTMLElement | null;
  children: ReactNode;
}

/** A change or command as one line. Its contents open below it, or beside the conversation. */
function DecisionRow({
  icon,
  title,
  titleIsPath = false,
  state,
  heading,
  summary,
  error,
  open,
  onToggle,
  reviewPane,
  children,
}: DecisionRowProps) {
  const contentId = useId();
  const headingId = useId();
  const errorText = error ? (
    <p
      className="whitespace-pre-wrap break-words px-4 pb-3 text-[0.8125rem] leading-5 text-danger"
      role="alert"
    >
      {error}
    </p>
  ) : null;

  return (
    <>
      <button
        type="button"
        data-decision-toggle
        aria-expanded={open}
        aria-controls={contentId}
        onClick={onToggle}
        className={cn(
          "flex min-h-11 w-full items-center gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-offset-[-2px]",
          open && reviewPane && "bg-white/[0.05]",
        )}
      >
        {icon}
        {titleIsPath ? (
          <FilePath path={title} className="flex-1 font-mono text-xs text-foreground" />
        ) : (
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-foreground" title={title}>
            {title}
          </span>
        )}
        <span
          className={cn(
            "flex shrink-0 items-center gap-1.5 text-[0.8125rem]",
            TONE_CLASS[state.tone],
          )}
        >
          {state.tone === "decision" ? (
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
          ) : null}
          {state.label}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-ink-subtle transition-transform duration-150",
            reviewPane ? "-rotate-90" : open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      {reviewPane && open ? (
        createPortal(
          <section
            id={contentId}
            aria-labelledby={headingId}
            className="flex min-h-0 flex-1 animate-slide-in flex-col"
          >
            <header className="px-4 pb-4 pr-14 pt-5">
              <h2 id={headingId} className="text-base font-semibold leading-6 text-foreground">
                {heading}
              </h2>
              <p className="mt-1 break-words font-mono text-[0.8125rem] leading-5 text-ink-muted">
                {title}
              </p>
              {summary ? (
                <p className="text-[0.8125rem] leading-5 text-ink-muted">{summary}</p>
              ) : null}
            </header>
            {errorText}
            <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">{children}</div>
          </section>,
          reviewPane,
        )
      ) : (
        <>
          {errorText}
          <div id={contentId} hidden={!open} className="animate-fade-in">
            {open ? (
              <>
                {summary ? (
                  <p className="px-4 pb-3 text-[0.8125rem] leading-5 text-ink-muted">{summary}</p>
                ) : null}
                {children}
              </>
            ) : null}
          </div>
        </>
      )}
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
  const t = useT().common;

  return (
    <div className="border-t border-line px-4 py-3">
      {note ? <p className="mb-3 text-[0.8125rem] leading-5 text-ink-muted">{note}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {busy ? (
          <span className="inline-flex items-center gap-1.5 text-[0.8125rem] text-ink-subtle">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            {t.working}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** The pressed button is replaced by the next step, so keyboard focus returns to the row. */
function useRowFocus() {
  const rowRef = useRef<HTMLLIElement | null>(null);

  const keepFocus = () => {
    const active = document.activeElement;
    const toggle = rowRef.current?.querySelector<HTMLElement>("[data-decision-toggle]");
    const content = document.getElementById(toggle?.getAttribute("aria-controls") ?? "");

    if (!active || active === document.body || content?.contains(active)) {
      toggle?.focus({ preventScroll: true });
    }
  };

  return { rowRef, keepFocus };
}

interface ItemProps {
  run: DurableAgentRun;
  open: boolean;
  onToggle: () => void;
  onSettled: () => void;
  reviewPane: HTMLElement | null;
}

function FileDecision({
  run,
  operation,
  open,
  onToggle,
  onSettled,
  reviewPane,
}: ItemProps & { operation: DurableOperationSummary }) {
  const t = useT().run;
  const { busy, error, perform } = useFileOperationActions(run);
  const { rowRef, keepFocus } = useRowFocus();
  const detailQuery = useDurableOperationDetail(open ? operation.id : null);
  const detail = open ? detailQuery.data : undefined;
  const counts = detail ? buildDiff(detail.baseContent, detail.proposedContent) : null;
  const kind = operationBlockKind(operation);
  const terminal = isTerminalDurableRunStatus(run.status);
  const changeKind = Object.hasOwn(t.approve, operation.changeKind)
    ? operation.changeKind
    : "modify";
  const recordedError = recordedProblem(operation);

  const act = async (
    action: "approve" | "reject" | "execute" | "cancel" | "reconcile" | "undo",
  ) => {
    const done = await perform(action, operation);
    keepFocus();

    if (done && action !== "approve") {
      onSettled();
    }
  };

  return (
    <li ref={rowRef}>
      <DecisionRow
        icon={<FileText className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />}
        title={operation.relativePath}
        titleIsPath
        state={fileState(operation, t)}
        heading={t.reviewChange}
        summary={counts ? t.linesChanged(counts.added, counts.removed) : null}
        error={error ?? recordedError}
        open={open}
        onToggle={onToggle}
        reviewPane={reviewPane}
      >
        {detailQuery.isPending ? (
          <p className="border-t border-line px-4 py-3 text-[0.8125rem] text-ink-subtle">
            {t.loadingChange}
          </p>
        ) : null}
        {detailQuery.isError ? (
          <p
            className="border-t border-line px-4 py-3 text-[0.8125rem] leading-5 text-danger"
            role="alert"
          >
            {describeError(detailQuery.error)}
          </p>
        ) : null}
        {detail ? (
          <OperationPreview
            detail={detail}
            relativePath={operation.relativePath}
            changeKind={operation.changeKind}
            className="border-t border-line"
            tall={reviewPane !== null}
            hideHeader
          />
        ) : null}

        {kind === "pending" ? (
          <ActionBar busy={busy} note={t.filePending}>
            {terminal ? null : (
              <ActionButton
                key="approve"
                variant="decision"
                disabled={busy || !detail}
                onAct={() => void act("approve")}
              >
                {t.approve[changeKind]}
              </ActionButton>
            )}
            <ActionButton
              key="reject"
              variant="secondary"
              disabled={busy}
              onAct={() => void act("reject")}
            >
              {t.reject}
            </ActionButton>
          </ActionBar>
        ) : null}

        {kind === "notExecuted" ? (
          <ActionBar busy={busy} note={t.fileApproved}>
            {terminal ? null : (
              <ActionButton
                key="execute"
                variant="decision"
                disabled={busy || !detail}
                onAct={() => void act("execute")}
              >
                {t.apply[changeKind]}
              </ActionButton>
            )}
            <ActionButton
              key="cancel"
              variant="secondary"
              disabled={busy}
              onAct={() => void act("cancel")}
            >
              {t.doNotApply}
            </ActionButton>
          </ActionBar>
        ) : null}

        {kind === "unknown" ? (
          <ActionBar busy={busy} note={t.fileUnknown}>
            <ActionButton
              key="reconcile"
              variant="decision"
              disabled={busy}
              onAct={() => void act("reconcile")}
            >
              {t.checkFile}
            </ActionButton>
          </ActionBar>
        ) : null}

        {canUndo(operation, run.status) ? (
          <ActionBar busy={busy} note={t.undoNote}>
            <ActionButton
              key="undo"
              variant="secondary"
              disabled={busy || !detail}
              onAct={() => void act("undo")}
            >
              {t.undo}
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
  reviewPane,
}: ItemProps & { command: DurableCommandSummary; onOpenWorkflow?: () => void }) {
  const messages = useT();
  const t = messages.run;
  const texts = commandTexts(messages, command);
  const remote = Boolean(command.mcp || command.page);
  const Icon = command.page ? Globe : command.mcp ? Plug : SquareTerminal;
  const { busy, error, perform } = useCommandActions(run);
  const { rowRef, keepFocus } = useRowFocus();
  const kind = commandBlockKind(command);
  const terminal = isTerminalDurableRunStatus(run.status);
  const reason = normalized(command.reason);
  const recordedError = recordedProblem(command);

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
        icon={<Icon className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />}
        title={commandDisplayText(command)}
        state={commandState(command, t)}
        heading={texts.review}
        error={error ?? recordedError}
        open={open}
        onToggle={onToggle}
        reviewPane={reviewPane}
      >
        <div className="space-y-2 border-t border-line px-4 py-3 text-[0.8125rem] leading-5 text-ink-muted">
          {kind === "pending" && remote ? <RemoteReview command={command} /> : null}
          {kind === "pending" && !remote ? (
            <CommandReview program={command.program} commandArguments={command.arguments} />
          ) : null}
          {reason ? <p className="break-words">{t.reason(reason)}</p> : null}
          <p>
            {[
              remote ? null : t.folder(normalized(command.cwdRelative) ?? "."),
              remote ? null : labelFor(t.risk, command.riskLevel),
              t.stopsAfter(command.timeoutSeconds),
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          {kind === "pending" ? (
            <p>
              {texts.reach} {texts.asks}
            </p>
          ) : null}
          {kind === "notExecuted" ? <p>{texts.reach}</p> : null}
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
                {texts.approve}
              </ActionButton>
            )}
            <ActionButton
              key="reject"
              variant="secondary"
              disabled={busy}
              onAct={() => void act("reject")}
            >
              {t.reject}
            </ActionButton>
          </ActionBar>
        ) : null}

        {kind === "notExecuted" ? (
          <ActionBar busy={busy} note={texts.approved}>
            {terminal ? null : (
              <ActionButton
                key="execute"
                variant="decision"
                disabled={busy}
                onAct={() => void act("execute")}
              >
                {texts.run}
              </ActionButton>
            )}
            <ActionButton
              key="cancel"
              variant="secondary"
              disabled={busy}
              onAct={() => void act("cancel")}
            >
              {t.doNotRun}
            </ActionButton>
          </ActionBar>
        ) : null}

        {kind === "running" ? (
          <ActionBar busy={busy} note={texts.stopNote}>
            <ActionButton
              key="stop"
              variant="secondary"
              disabled={busy}
              onAct={() => void act("cancel")}
            >
              {texts.stop}
            </ActionButton>
          </ActionBar>
        ) : null}

        {kind?.startsWith("unknown") ? (
          <ActionBar busy={busy} note={remote ? texts.unknown : t.commandUnknown}>
            <Button key="verify" variant="decision" onClick={onOpenWorkflow}>
              {t.recordOutcome}
            </Button>
          </ActionBar>
        ) : null}

        {kind === null && onOpenWorkflow ? (
          <ActionBar busy={false}>
            <Button key="output" variant="secondary" size="sm" onClick={onOpenWorkflow}>
              {t.seeOutput}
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
  /** Shows the open item here instead of below its row. */
  reviewPane?: HTMLElement | null;
}

/** Takes back everything that a finished task wrote. One change alone has its own button. */
function UndoAll({
  run,
  operations,
}: {
  run: DurableAgentRun;
  operations: DurableOperationSummary[];
}) {
  const t = useT().run;
  const { busy, error, undoAll } = useFileOperationActions(run);
  const applied = operations.filter((operation) => canUndo(operation, run.status));

  if (applied.length < 2 && !error) {
    return null;
  }

  return (
    <li>
      {error ? (
        <p
          className="whitespace-pre-wrap break-words px-4 pt-3 text-[0.8125rem] leading-5 text-danger"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      {applied.length > 1 ? (
        <ActionBar busy={busy} note={t.undoAllNote}>
          <ActionButton variant="secondary" disabled={busy} onAct={() => void undoAll(applied)}>
            {t.undoAll(applied.length)}
          </ActionButton>
        </ActionBar>
      ) : null}
    </li>
  );
}

/**
 * Every file change and command of a run in one card. The first one that needs the user is open,
 * and the next one opens when it is settled.
 */
export function RunDecisions({
  run,
  operations,
  commands,
  onOpenWorkflow,
  reviewPane = null,
}: RunDecisionsProps) {
  const t = useT().run;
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
      aria-label={t.changesAndCommands}
      className="animate-rise divide-y divide-line overflow-hidden rounded-xl border border-line-strong bg-surface"
    >
      {foldSettled ? (
        <li>
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setSettledShown(true)}
            className="flex min-h-11 w-full items-center gap-2.5 px-4 py-2.5 text-left text-[0.8125rem] text-ink-muted transition-colors hover:bg-white/[0.03] hover:text-foreground focus-visible:outline-offset-[-2px]"
          >
            <span className="flex-1">{t.showFinished(settledCount)}</span>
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
          reviewPane,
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
      <UndoAll run={run} operations={operations} />
    </ul>
  );
}
