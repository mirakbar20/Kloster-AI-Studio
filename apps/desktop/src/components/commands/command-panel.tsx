import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { CommandForm } from "@/components/commands/command-form";
import { CommandReview } from "@/components/commands/command-review";
import { CommandTestSummary } from "@/components/durable/command-test-summary";
import { Button } from "@/components/ui/button";
import { TextPreview } from "@/components/ui/text-preview";
import {
  commandKeys,
  useApproveCommand,
  useCancelCommand,
  useCommand,
  useCommands,
  useRejectCommand,
} from "@/hooks/use-commands";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { labelFor } from "@/i18n/label";
import { formatCommandLine } from "@/lib/command-display";
import { parseTestSummary } from "@/lib/test-summary";
import { cn } from "@/lib/utils";
import type { CommandRunSummary, CommandStatus } from "@/types/command";

const MAX_STREAM_CHARS = 256 * 1024;

const STATUS_CLASS: Record<CommandStatus, string> = {
  pending: "text-foreground",
  running: "text-ink-muted",
  completed: "text-success",
  failed: "text-danger",
  timed_out: "text-danger",
  cancelled: "text-ink-subtle",
  rejected: "text-ink-subtle",
};

function commandText(command: CommandRunSummary): string {
  return formatCommandLine(command.program, command.arguments);
}

/** Commands of a project: each one waits for approval, then shows its output. */
export function CommandPanel({ projectId }: { projectId: string }) {
  const { commands: t, common, run } = useT();
  const queryClient = useQueryClient();
  const commands = useCommands(projectId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [streams, setStreams] = useState<Record<string, { stdout: string; stderr: string }>>({});
  const detail = useCommand(selectedId);
  const approve = useApproveCommand(projectId);
  const reject = useRejectCommand(projectId);
  const cancel = useCancelCommand(projectId);
  const list = useMemo(() => commands.data ?? [], [commands.data]);

  useEffect(() => {
    if (list.length === 0) {
      if (selectedId) {
        setSelectedId(null);
      }
      return;
    }

    if (!selectedId || !list.some((command) => command.id === selectedId)) {
      const preferred = list.find(
        (command) => command.status === "pending" || command.status === "running",
      );
      setSelectedId(preferred?.id ?? list[0].id);
    }
  }, [list, selectedId]);

  const appendStream = (id: string, stream: "stdout" | "stderr", chunk: string) => {
    setStreams((previous) => {
      const current = previous[id] ?? { stdout: "", stderr: "" };

      return {
        ...previous,
        [id]: { ...current, [stream]: `${current[stream]}${chunk}`.slice(-MAX_STREAM_CHARS) },
      };
    });
  };

  const approveAndRun = (commandId: string) => {
    setError(null);
    setStreams((previous) => ({ ...previous, [commandId]: { stdout: "", stderr: "" } }));
    approve.mutate(
      {
        id: commandId,
        onEvent: (event) => {
          if (event.kind === "stdout" || event.kind === "stderr") {
            appendStream(commandId, event.kind, event.chunk);
          } else if (event.kind === "finished") {
            void queryClient.invalidateQueries({ queryKey: commandKeys.detail(commandId) });
            void queryClient.invalidateQueries({ queryKey: commandKeys.list(projectId) });
          }
        },
      },
      { onError: (failure) => setError(describeError(failure)) },
    );
  };

  const selected = detail.data;
  const summary = selected?.summary;
  const busy = approve.isPending || reject.isPending || cancel.isPending;
  const live = selectedId ? streams[selectedId] : undefined;
  const stdout = selected?.stdout ?? live?.stdout ?? "";
  const stderr = selected?.stderr ?? live?.stderr ?? "";
  const tests = useMemo(
    () => (summary && summary.status !== "running" ? parseTestSummary(stdout) : null),
    [summary, stdout],
  );

  return (
    <div className="space-y-4 text-[0.8125rem] leading-5 text-ink-muted">
      <CommandForm
        projectId={projectId}
        onAdded={(commandId) => {
          setError(null);
          setSelectedId(commandId);
        }}
      />

      {commands.isPending ? <p className="text-ink-subtle">{t.loading}</p> : null}
      {commands.isError ? (
        <p className="text-danger" role="alert">
          {describeError(commands.error)}
        </p>
      ) : null}
      {commands.isSuccess && list.length === 0 ? <p>{t.none}</p> : null}

      {list.length > 0 ? (
        <div
          role="group"
          aria-label={t.history}
          className="divide-y divide-line overflow-hidden rounded-lg border border-line"
        >
          {list.map((command) => (
            <button
              key={command.id}
              type="button"
              aria-pressed={command.id === selectedId}
              onClick={() => {
                setSelectedId(command.id);
                setError(null);
              }}
              className={cn(
                "flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors focus-visible:outline-offset-[-2px]",
                command.id === selectedId ? "bg-white/[0.06]" : "hover:bg-white/[0.03]",
              )}
            >
              <span
                className="min-w-0 truncate font-mono text-xs text-foreground"
                title={commandText(command)}
              >
                {commandText(command)}
              </span>
              <span className={cn("shrink-0 text-xs", STATUS_CLASS[command.status])}>
                {labelFor(t.status, command.status)}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {error ? (
        <p className="text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {detail.isLoading ? <p className="text-ink-subtle">{t.loadingOne}</p> : null}
      {detail.isError ? (
        <p className="text-danger" role="alert">
          {describeError(detail.error)}
        </p>
      ) : null}

      {summary ? (
        <section aria-label={commandText(summary)} className="space-y-3">
          {summary.status === "pending" ? (
            <CommandReview program={summary.program} commandArguments={summary.arguments} />
          ) : (
            <p className="break-all font-mono text-xs leading-5 text-foreground">
              {commandText(summary)}
            </p>
          )}
          <p className="break-words">
            {[
              t.inFolder(summary.cwdRelative || "."),
              labelFor(run.risk, summary.riskLevel),
              summary.exitCode === null ? null : t.exitCode(summary.exitCode),
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          {summary.reason ? <p className="break-words">{run.reason(summary.reason)}</p> : null}

          {summary.status === "pending" ? (
            <>
              <p>{t.warning}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="decision"
                  size="sm"
                  disabled={busy}
                  onClick={() => approveAndRun(summary.id)}
                >
                  {t.approveAndRun}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    reject.mutate(summary.id, {
                      onError: (failure) => setError(describeError(failure)),
                    })
                  }
                >
                  {t.reject}
                </Button>
              </div>
            </>
          ) : null}

          {summary.status === "running" ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() =>
                  cancel.mutate(summary.id, {
                    onError: (failure) => setError(describeError(failure)),
                  })
                }
              >
                {common.stop}
              </Button>
              <p>{stdout || stderr ? t.receiving : t.waitingOutput}</p>
            </div>
          ) : null}

          {summary.error ? (
            <p className="whitespace-pre-wrap break-words text-danger" role="alert">
              {describeError(summary.error)}
            </p>
          ) : null}
          {tests ? (
            <CommandTestSummary summary={tests} truncated={summary.outputTruncated} />
          ) : null}
          {stdout ? <TextPreview label={t.output} content={stdout} /> : null}
          {stderr ? <TextPreview label={t.errorOutput} content={stderr} tone="danger" /> : null}
          {summary.outputTruncated ? <p className="text-warning">{t.truncated}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
