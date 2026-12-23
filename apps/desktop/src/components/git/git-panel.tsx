import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyNote } from "@/components/ui/empty-note";
import { TextPreview } from "@/components/ui/text-preview";
import { useGitDiff, useGitStatus } from "@/hooks/use-git";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { cn } from "@/lib/utils";
import type { GitStatusEntry } from "@/types/git";

type EntryState = "new" | "changed" | "deleted" | "renamed" | "conflict";

const STATE_CLASS: Record<EntryState, string> = {
  new: "text-success",
  changed: "text-ink-subtle",
  deleted: "text-danger",
  renamed: "text-ink-subtle",
  conflict: "text-warning",
};

function entryState(entry: GitStatusEntry): EntryState {
  const code = `${entry.indexStatus}${entry.worktreeStatus}`;

  if (code.includes("U") || code === "AA" || code === "DD") {
    return "conflict";
  }

  if (entry.untracked) {
    return "new";
  }

  if (code.includes("D")) {
    return "deleted";
  }

  if (entry.originalPath) {
    return "renamed";
  }

  return code.includes("A") ? "new" : "changed";
}

/** Files that differ from the last commit. Git is only read here. */
export function GitPanel({ projectId }: { projectId: string }) {
  const t = useT().git;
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

  if (status.isPending) {
    return <p className="text-[0.8125rem] text-ink-subtle">{t.loading}</p>;
  }

  if (status.isError) {
    return (
      <p className="text-[0.8125rem] text-danger" role="alert">
        {describeError(status.error)}
      </p>
    );
  }

  if (!status.data?.isRepo) {
    return (
      <EmptyNote
        title={t.notRepo}
        detail={status.data?.error ? describeError(status.data.error) : t.notRepoDetail}
      />
    );
  }

  const { ahead, behind, branch, truncated, upstream } = status.data;
  const distance = [
    ahead !== null && ahead > 0 ? t.ahead(ahead) : null,
    behind !== null && behind > 0 ? t.behind(behind) : null,
  ].filter(Boolean);

  return (
    <div className="space-y-4 text-[0.8125rem] leading-5 text-ink-muted">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">
            {branch === "(detached)" ? t.detached : (branch ?? t.noBranch)}
          </p>
          {upstream ? (
            <p className="truncate text-ink-subtle">
              <span className="font-mono text-xs">{upstream}</span>
              {distance.length > 0 ? `, ${distance.join(", ")}` : ""}
            </p>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t.refresh}
          title={t.refresh}
          disabled={status.isFetching}
          onClick={() => void queryClient.invalidateQueries({ queryKey: ["git", projectId] })}
        >
          <RefreshCw className={cn(status.isFetching && "animate-spin")} aria-hidden="true" />
        </Button>
      </div>

      <p className="text-ink-subtle">{t.readOnly}</p>

      {truncated ? (
        <p className="text-warning" role="status">
          {t.truncated}
        </p>
      ) : null}

      {entries.length === 0 ? (
        <EmptyNote title={t.clean} detail={t.cleanDetail} />
      ) : (
        <div
          role="group"
          aria-label={t.changes}
          className="divide-y divide-line overflow-hidden rounded-lg border border-line"
        >
          {entries.map((entry) => {
            const state = entryState(entry);

            return (
              <button
                key={`${entry.path}:${entry.originalPath ?? ""}`}
                type="button"
                aria-pressed={entry.path === selectedPath}
                onClick={() => setSelectedPath(entry.path)}
                className={cn(
                  "flex w-full items-start gap-3 px-3 py-2 text-left transition-colors focus-visible:outline-offset-[-2px]",
                  entry.path === selectedPath ? "bg-white/[0.06]" : "hover:bg-white/[0.03]",
                )}
              >
                <span className="min-w-0 flex-1 font-mono text-xs leading-5">
                  <span className="block truncate text-foreground" title={entry.path}>
                    {entry.path}
                  </span>
                  {entry.originalPath ? (
                    <span className="block truncate text-ink-subtle">
                      {t.renamedFrom(entry.originalPath)}
                    </span>
                  ) : null}
                </span>
                <span className={cn("shrink-0 text-xs leading-5", STATE_CLASS[state])}>
                  {t.state[state]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {selectedEntry ? (
        <section aria-label={selectedEntry.path} className="space-y-3">
          {selectedEntry.untracked ? (
            <p className="text-ink-subtle">{t.untracked}</p>
          ) : diff.isPending ? (
            <p className="text-ink-subtle">{t.loadingDiff}</p>
          ) : diff.isError ? (
            <p className="text-danger" role="alert">
              {describeError(diff.error)}
            </p>
          ) : diff.data && (diff.data.worktreeDiff.trim() || diff.data.stagedDiff.trim()) ? (
            <>
              {diff.data.worktreeDiff.trim() ? (
                <TextPreview label={t.worktree} content={diff.data.worktreeDiff} />
              ) : null}
              {diff.data.stagedDiff.trim() ? (
                <TextPreview label={t.staged} content={diff.data.stagedDiff} />
              ) : null}
              {diff.data.truncated ? <p className="text-warning">{t.diffTruncated}</p> : null}
            </>
          ) : (
            <p className="text-ink-subtle">{t.noDiff}</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
