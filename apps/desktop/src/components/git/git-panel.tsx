import { useQueryClient } from "@tanstack/react-query";
import { GitBranch, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGitDiff, useGitStatus } from "@/hooks/use-git";
import { cn } from "@/lib/utils";
import { toErrorMessage } from "@/services/tauri";
import type { GitStatusEntry } from "@/types/git";

function entryCode(entry: GitStatusEntry): string {
  if (entry.untracked) {
    return "??";
  }

  return `${entry.indexStatus}${entry.worktreeStatus}`;
}

export function GitPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const status = useGitStatus(projectId);
  const entries = useMemo(() => status.data?.entries ?? [], [status.data?.entries]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  useEffect(() => {
    if (!status.data?.isRepo || entries.length === 0) {
      if (selectedPath) {
        setSelectedPath(null);
      }
      return;
    }

    if (!selectedPath || !entries.some((entry) => entry.path === selectedPath)) {
      setSelectedPath(entries[0].path);
    }
  }, [entries, selectedPath, status.data?.isRepo]);

  const selectedEntry = entries.find((entry) => entry.path === selectedPath) ?? null;
  const diff = useGitDiff(
    projectId,
    selectedEntry && !selectedEntry.untracked ? selectedEntry.path : null,
  );

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["git", projectId] });
  };

  if (status.isPending) {
    return <p className="text-xs text-ink-subtle">Loading Git status…</p>;
  }

  if (status.isError) {
    return (
      <p className="text-xs text-danger" role="alert">
        {toErrorMessage(status.error)}
      </p>
    );
  }

  if (!status.data?.isRepo) {
    return (
      <div className="space-y-2 rounded-lg border border-dashed border-line px-3 py-5 text-center">
        <GitBranch className="mx-auto size-4 text-ink-subtle" aria-hidden="true" />
        <p className="text-xs font-medium text-foreground">Not a Git repository root</p>
        <p className="text-2xs leading-4 text-ink-subtle">
          {status.data?.error ?? "Open the top-level folder of a Git repository to inspect it."}
        </p>
      </div>
    );
  }

  const branchLabel =
    status.data.branch === "(detached)" ? "detached HEAD" : (status.data.branch ?? "No branch");

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <GitBranch className="size-3.5 text-ink-muted" aria-hidden="true" />
            <span className="truncate">{branchLabel}</span>
          </p>
          {status.data.upstream ? (
            <p className="mt-0.5 truncate font-mono text-2xs text-ink-subtle">
              {status.data.upstream}
              {status.data.ahead !== null && status.data.ahead > 0
                ? ` · ahead ${status.data.ahead}`
                : ""}
              {status.data.behind !== null && status.data.behind > 0
                ? ` · behind ${status.data.behind}`
                : ""}
            </p>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Refresh git status"
          onClick={refresh}
          disabled={status.isFetching}
        >
          <RefreshCw
            className={cn("size-3.5", status.isFetching ? "animate-spin" : "")}
            aria-hidden="true"
          />
        </Button>
      </div>

      <p className="rounded-md border border-line bg-white/[0.02] px-2.5 py-1.5 text-2xs leading-4 text-ink-subtle">
        Read-only fixed Git inspection: no pager, external diff, textconv, network, or repository
        mutation.
      </p>

      {status.data.truncated ? (
        <p className="text-2xs text-warning" role="status">
          Git status output was truncated.
        </p>
      ) : null}

      {entries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line px-3 py-5 text-center">
          <p className="text-xs font-medium text-foreground">Working tree clean</p>
          <p className="mt-1 text-2xs text-ink-subtle">
            No staged, unstaged, untracked, or conflicted files.
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-1" aria-label="Git changes">
            {entries.map((entry) => {
              const active = entry.path === selectedPath;
              const variant = entry.untracked
                ? "warning"
                : entryCode(entry).includes("D")
                  ? "danger"
                  : "neutral";

              return (
                <button
                  key={`${entry.path}:${entry.originalPath ?? ""}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedPath(entry.path)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors",
                    active
                      ? "border-line-strong bg-white/[0.06]"
                      : "border-line bg-white/[0.02] hover:border-line-strong",
                  )}
                >
                  <Badge variant={variant} className="shrink-0 font-mono">
                    {entryCode(entry)}
                  </Badge>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-2xs text-ink-muted">
                      {entry.path}
                    </span>
                    {entry.originalPath ? (
                      <span className="block truncate font-mono text-[0.65rem] text-ink-subtle">
                        from {entry.originalPath}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedEntry ? (
            <div className="rounded-lg border border-line bg-white/[0.02]">
              <div className="border-b border-line px-2.5 py-2">
                <p className="truncate font-mono text-2xs text-foreground">{selectedEntry.path}</p>
              </div>

              {selectedEntry.untracked ? (
                <p className="px-2.5 py-2 text-2xs text-ink-subtle">
                  Untracked file — Git has no diff for it until it is staged.
                </p>
              ) : diff.isPending ? (
                <p className="px-2.5 py-2 text-2xs text-ink-subtle">Loading diff…</p>
              ) : diff.isError ? (
                <p className="px-2.5 py-2 text-2xs text-danger" role="alert">
                  {toErrorMessage(diff.error)}
                </p>
              ) : diff.data && (diff.data.worktreeDiff.trim() || diff.data.stagedDiff.trim()) ? (
                <>
                  {diff.data.worktreeDiff.trim() ? (
                    <div>
                      <p className="border-b border-line px-2.5 py-1.5 text-2xs font-medium uppercase tracking-[0.1em] text-ink-subtle">
                        Working tree
                      </p>
                      <pre className="scrollbar-thin max-h-64 overflow-auto whitespace-pre-wrap break-words bg-[#0b0e13] p-2.5 font-mono text-[0.65rem] leading-4 text-ink-muted">
                        {diff.data.worktreeDiff}
                      </pre>
                    </div>
                  ) : null}
                  {diff.data.stagedDiff.trim() ? (
                    <div>
                      <p className="border-y border-line px-2.5 py-1.5 text-2xs font-medium uppercase tracking-[0.1em] text-ink-subtle">
                        Staged
                      </p>
                      <pre className="scrollbar-thin max-h-64 overflow-auto whitespace-pre-wrap break-words bg-[#0b0e13] p-2.5 font-mono text-[0.65rem] leading-4 text-ink-muted">
                        {diff.data.stagedDiff}
                      </pre>
                    </div>
                  ) : null}
                  {diff.data.truncated ? (
                    <p className="border-t border-line px-2.5 py-1.5 text-2xs text-warning">
                      Diff was truncated at 512 KiB.
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="px-2.5 py-2 text-2xs text-ink-subtle">
                  No working-tree or staged diff for this path.
                </p>
              )}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
