import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Play, Square, Terminal, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CommandReview } from "@/components/commands/command-review";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  commandKeys,
  useApproveCommand,
  useCancelCommand,
  useCommand,
  useCommands,
  useRejectCommand,
} from "@/hooks/use-commands";
import { formatCommandLine } from "@/lib/command-display";
import { parseTestSummary } from "@/lib/test-summary";
import { cn } from "@/lib/utils";
import { proposeCommand } from "@/services/commands";
import { toErrorMessage } from "@/services/tauri";
import type { CommandRunSummary, CommandStatus } from "@/types/command";

const MAX_STREAM_CHARS = 256 * 1024;

interface CommandPanelProps {
  projectId: string;
}

function formatCommand(command: CommandRunSummary): string {
  return formatCommandLine(command.program, command.arguments);
}

function statusVariant(status: CommandStatus) {
  if (status === "completed") {
    return "success" as const;
  }
  if (status === "pending" || status === "running") {
    return "warning" as const;
  }
  if (status === "failed" || status === "timed_out" || status === "cancelled") {
    return "accent" as const;
  }
  return "neutral" as const;
}

export function CommandPanel({ projectId }: CommandPanelProps) {
  const queryClient = useQueryClient();
  const commands = useCommands(projectId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [program, setProgram] = useState("");
  const [argsText, setArgsText] = useState("");
  const [cwd, setCwd] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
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

  const handlePropose = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const programValue = program.trim();
    const argumentsList = argsText
      .split("\n")
      .map((argument) => argument.trim())
      .filter(Boolean);

    if (!programValue) {
      setError("Enter a program name.");
      return;
    }

    setSubmitting(true);

    try {
      const proposed = await proposeCommand({
        projectId,
        program: programValue,
        arguments: argumentsList,
        cwdRelative: cwd.trim(),
        reason: reason.trim() || undefined,
      });

      setProgram("");
      setArgsText("");
      setCwd("");
      setReason("");
      await queryClient.invalidateQueries({ queryKey: commandKeys.list(projectId) });
      setSelectedId(proposed.summary.id);
    } catch (proposeError) {
      setError(toErrorMessage(proposeError));
    } finally {
      setSubmitting(false);
    }
  };

  const appendStream = (id: string, stream: "stdout" | "stderr", chunk: string) => {
    setStreams((previous) => {
      const current = previous[id] ?? { stdout: "", stderr: "" };
      const next = `${current[stream]}${chunk}`.slice(-MAX_STREAM_CHARS);

      return {
        ...previous,
        [id]: { ...current, [stream]: next },
      };
    });
  };

  const selected = detail.data;
  const busy = approve.isPending || reject.isPending || cancel.isPending;
  const liveStream = selectedId ? streams[selectedId] : undefined;
  const combinedStdout = selected?.stdout ?? liveStream?.stdout ?? "";
  const combinedStderr = selected?.stderr ?? liveStream?.stderr ?? "";
  const hasOutput = Boolean(combinedStdout || combinedStderr);
  const testSummary = useMemo(
    () =>
      selected && selected.summary.status !== "running" ? parseTestSummary(combinedStdout) : null,
    [selected, combinedStdout],
  );

  return (
    <div className="space-y-3">
      <details className="group rounded-lg border border-line bg-white/[0.02]">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-xs text-ink-muted">
          <ChevronDown
            className="size-3.5 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
          New command
        </summary>
        <form onSubmit={handlePropose} className="space-y-2 border-t border-line p-3">
          <label className="block">
            <span className="mb-1 block text-2xs text-ink-subtle">Program (PATH name only)</span>
            <Input
              value={program}
              onChange={(event) => setProgram(event.target.value)}
              placeholder="pnpm"
              aria-label="Command program"
              spellCheck={false}
              className="h-7 font-mono text-xs"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-2xs text-ink-subtle">
              Arguments (one per line; no shell)
            </span>
            <textarea
              value={argsText}
              onChange={(event) => setArgsText(event.target.value)}
              aria-label="Command arguments"
              spellCheck={false}
              rows={3}
              placeholder={"test\n--runInBand"}
              className="scrollbar-thin block w-full resize-y rounded-md border border-line bg-white/[0.03] px-2 py-1.5 font-mono text-xs text-foreground placeholder:text-ink-subtle focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/15"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-2xs text-ink-subtle">Relative cwd</span>
              <Input
                value={cwd}
                onChange={(event) => setCwd(event.target.value)}
                placeholder="."
                aria-label="Command working directory"
                className="h-7 font-mono text-xs"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-2xs text-ink-subtle">Reason</span>
              <Input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Run tests"
                aria-label="Command reason"
                className="h-7 text-xs"
              />
            </label>
          </div>
          <Button type="submit" variant="secondary" size="sm" disabled={submitting}>
            {submitting ? "Proposing…" : "Propose command"}
          </Button>
        </form>
      </details>

      {error ? (
        <p
          className="rounded-md border border-danger/25 bg-danger/[0.05] px-2.5 py-1.5 text-2xs text-danger"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {commands.isPending ? <p className="text-xs text-ink-subtle">Loading commands…</p> : null}
      {commands.isError ? (
        <p className="text-xs text-danger" role="alert">
          {toErrorMessage(commands.error)}
        </p>
      ) : null}

      {list.length === 0 && !commands.isPending ? (
        <div className="rounded-lg border border-dashed border-line px-3 py-4 text-center">
          <Terminal className="mx-auto size-4 text-ink-subtle" aria-hidden="true" />
          <p className="mt-2 text-2xs text-ink-subtle">
            No commands yet. Agent proposals and manual commands appear here for explicit approval.
          </p>
        </div>
      ) : null}

      {list.length > 0 ? (
        <div className="space-y-1" aria-label="Command history">
          {list.map((command) => {
            const active = command.id === selectedId;

            return (
              <button
                key={command.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedId(command.id);
                  setError(null);
                }}
                className={cn(
                  "w-full rounded-md border px-2.5 py-1.5 text-left transition-colors",
                  active
                    ? "border-accent/35 bg-accent/[0.06]"
                    : "border-line bg-white/[0.02] hover:border-line-strong",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-mono text-2xs text-ink-muted">
                    {formatCommand(command)}
                  </span>
                  <Badge variant={statusVariant(command.status)}>{command.status}</Badge>
                </span>
                <span className="mt-0.5 flex items-center gap-2 text-2xs text-ink-subtle">
                  <span>{command.riskLevel} risk</span>
                  <span>·</span>
                  <span>{command.cwdRelative || "."}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {detail.isPending ? <p className="text-xs text-ink-subtle">Loading command…</p> : null}
      {detail.isError ? (
        <p className="text-xs text-danger" role="alert">
          {toErrorMessage(detail.error)}
        </p>
      ) : null}

      {selected ? (
        <div className="rounded-lg border border-line bg-white/[0.02]">
          <div className="border-b border-line px-3 py-2">
            {selected.summary.status === "pending" ? (
              <CommandReview
                program={selected.summary.program}
                commandArguments={selected.summary.arguments}
              />
            ) : (
              <p className="break-all font-mono text-2xs text-foreground">
                {formatCommand(selected.summary)}
              </p>
            )}
            <p className="mt-1 text-2xs text-ink-subtle">
              cwd {selected.summary.cwdRelative || "."} · {selected.summary.riskLevel} risk
              {selected.summary.reason ? ` · ${selected.summary.reason}` : ""}
            </p>
          </div>

          {selected.summary.status === "pending" ? (
            <div className="border-b border-line bg-warning/[0.04] px-3 py-2 text-2xs leading-4 text-ink-muted">
              Review the exact program and arguments. Commands are not sandboxed; approval asks once
              more in a system dialog, then runs them with the project directory and a sanitized
              environment.
            </div>
          ) : null}

          {selected.summary.error ? (
            <p className="border-b border-line px-3 py-2 text-2xs text-danger" role="alert">
              {selected.summary.error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
            {selected.summary.status === "pending" ? (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setError(null);
                    const commandId = selected.summary.id;
                    setStreams((previous) => ({
                      ...previous,
                      [commandId]: { stdout: "", stderr: "" },
                    }));
                    approve.mutate(
                      {
                        id: commandId,
                        onEvent: (event) => {
                          if (event.kind === "stdout") {
                            appendStream(commandId, "stdout", event.chunk);
                          } else if (event.kind === "stderr") {
                            appendStream(commandId, "stderr", event.chunk);
                          } else if (event.kind === "finished") {
                            void queryClient.invalidateQueries({
                              queryKey: commandKeys.detail(commandId),
                            });
                            void queryClient.invalidateQueries({
                              queryKey: commandKeys.list(projectId),
                            });
                          }
                        },
                      },
                      {
                        onError: (approveError) => setError(toErrorMessage(approveError)),
                      },
                    );
                  }}
                >
                  <Play aria-hidden="true" />
                  Approve & run
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    reject.mutate(selected.summary.id, {
                      onError: (rejectError) => setError(toErrorMessage(rejectError)),
                    });
                  }}
                >
                  <X aria-hidden="true" />
                  Reject
                </Button>
              </>
            ) : null}

            {selected.summary.status === "running" ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => {
                  cancel.mutate(selected.summary.id, {
                    onError: (cancelError) => setError(toErrorMessage(cancelError)),
                  });
                }}
              >
                <Square aria-hidden="true" />
                Cancel
              </Button>
            ) : null}

            <span className="ml-auto text-2xs text-ink-subtle">
              {selected.summary.exitCode !== null ? `exit ${selected.summary.exitCode}` : ""}
            </span>
          </div>

          {testSummary ? (
            <div
              className="flex flex-wrap items-center gap-1.5 border-t border-line px-3 py-2"
              aria-label="Test summary"
            >
              <span className="text-2xs text-ink-subtle">Tests</span>
              <Badge variant="success">{testSummary.passed} passed</Badge>
              {testSummary.failed > 0 ? (
                <Badge variant="danger">{testSummary.failed} failed</Badge>
              ) : null}
              {testSummary.ignored > 0 ? (
                <Badge variant="neutral">{testSummary.ignored} ignored</Badge>
              ) : null}
              {testSummary.skipped > 0 ? (
                <Badge variant="warning">{testSummary.skipped} skipped</Badge>
              ) : null}
            </div>
          ) : null}

          {testSummary && testSummary.failures.length > 0 ? (
            <div className="border-t border-line px-3 py-2">
              <p className="text-2xs text-ink-subtle">Failed tests</p>
              <ul className="mt-1 space-y-0.5" aria-label="Failed tests">
                {testSummary.failures.slice(0, 8).map((failure) => (
                  <li
                    key={failure}
                    className="truncate font-mono text-[0.65rem] text-danger"
                    title={failure}
                  >
                    {failure}
                  </li>
                ))}
              </ul>
              {testSummary.failures.length > 8 ? (
                <p className="mt-1 text-2xs text-ink-subtle">
                  +{testSummary.failures.length - 8} more failures
                </p>
              ) : null}
            </div>
          ) : null}

          {selected.summary.status === "running" ? (
            <p className="px-3 py-2 text-2xs text-accent">
              {hasOutput ? "Streaming output…" : "Running… waiting for output."}
            </p>
          ) : null}

          {hasOutput ? (
            <pre className="scrollbar-thin max-h-64 overflow-auto whitespace-pre-wrap break-words border-t border-line bg-[#0b0e13] p-2.5 font-mono text-[0.65rem] leading-4 text-ink-muted">
              {combinedStdout}
              {combinedStderr ? `\n${combinedStderr}` : ""}
            </pre>
          ) : null}

          {selected.summary.outputTruncated ? (
            <p className="border-t border-line px-3 py-1.5 text-2xs text-warning">
              Output was truncated at 256 KiB.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
