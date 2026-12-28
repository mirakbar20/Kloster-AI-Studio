/* eslint-disable react-refresh/only-export-components */
import { VisibleText } from "@/components/commands/command-review";
import { useT, type Messages } from "@/i18n";
import type { DurableCommandSummary } from "@/types/durable-agent";

/** An MCP call or a page waits for approval like a command, but says other things about itself. */
export function commandTexts(
  { extensions, run, workflow }: Messages,
  command: Pick<DurableCommandSummary, "mcp" | "page">,
) {
  if (command.page) {
    return {
      review: extensions.pageReview,
      reach: extensions.pageReach,
      asks: extensions.callAsks,
      approve: extensions.pageApprove,
      approved: extensions.pageApproved,
      run: extensions.pageRead,
      stop: extensions.pageStop,
      stopNote: extensions.pageStopNote,
      mayHaveRun: extensions.pageUnknown,
      rejected: extensions.pageNotRead,
      notRun: extensions.pageNotRead,
      started: extensions.pageStarted,
      done: extensions.pageDone,
      failed: extensions.pageFailed,
      unknown: extensions.pageUnknown,
      cancelled: extensions.pageNotRead,
      stillRunning: extensions.pageStarted,
    };
  }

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

/** The exact call or page awaiting a decision. Like a command, it is never shortened or scrolled. */
export function RemoteReview({
  command,
}: {
  command: Pick<DurableCommandSummary, "mcp" | "page">;
}) {
  const t = useT().extensions;
  const { mcp, page } = command;
  const lines: [string, string][] = page
    ? [
        [t.pageAddress, page.address],
        ...(page.start > 0 ? ([[t.pageFrom, String(page.start)]] as [string, string][]) : []),
      ]
    : mcp
      ? [
          ["MCP", mcp.server],
          [t.action, mcp.tool],
          [t.callData, mcp.arguments],
        ]
      : [];

  return (
    <dl aria-label={page ? t.pageReview : t.callReview} className="space-y-1.5">
      {lines.map(([label, value]) => (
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
