/* eslint-disable react-refresh/only-export-components */
import { VisibleText } from "@/components/commands/command-review";
import { useT, type Messages } from "@/i18n";
import type { DurableCommandSummary } from "@/types/durable-agent";

/** An MCP call waits for approval like a command, but it says other things about itself. */
export function commandTexts(
  { extensions, run, workflow }: Messages,
  command: Pick<DurableCommandSummary, "mcp">,
) {
  return command.mcp
    ? {
        review: extensions.callReview,
        reach: extensions.callReach,
        asks: extensions.callAsks,
        approve: extensions.callApprove,
        approved: extensions.callApproved,
        run: extensions.callSend,
        stop: extensions.callStop,
        stopNote: extensions.callStopNote,
        mayHaveRun: extensions.callUnknown,
        rejected: extensions.callNotSent,
        notRun: extensions.callNotSent,
        started: extensions.callStarted,
        done: extensions.callDone,
        failed: extensions.callFailed,
        unknown: extensions.callUnknown,
        cancelled: extensions.callCancelled,
        stillRunning: extensions.callStarted,
      }
    : {
        review: run.reviewCommand,
        reach: run.commandReach,
        asks: run.commandAsks,
        approve: run.approveCommand,
        approved: run.commandApproved,
        run: run.runCommand,
        stop: run.stopCommand,
        stopNote: run.stopNote,
        mayHaveRun: workflow.unknown.warning,
        rejected: run.notices.commandRejected,
        notRun: run.notices.commandCancelled,
        started: run.notices.commandStarted,
        done: run.notices.commandDone,
        failed: run.notices.commandFailed,
        unknown: run.notices.commandUnknown,
        cancelled: run.notices.commandCancelled,
        stillRunning: run.notices.commandStillRunning,
      };
}

/** The exact call awaiting a decision. Like a command, it is never shortened or scrolled. */
export function McpCallReview({ call }: { call: NonNullable<DurableCommandSummary["mcp"]> }) {
  const t = useT().extensions;

  return (
    <dl aria-label={t.callReview} className="space-y-1.5">
      {[
        ["MCP", call.server],
        [t.action, call.tool],
        [t.callData, call.arguments],
      ].map(([label, value]) => (
        <div key={label} className="flex flex-wrap gap-x-3">
          <dt className="w-20 shrink-0 text-xs leading-5 text-ink-subtle">{label}</dt>
          <dd className="min-w-0 flex-1 basis-60 whitespace-pre-wrap break-all font-mono text-xs leading-5 text-foreground">
            <VisibleText value={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
