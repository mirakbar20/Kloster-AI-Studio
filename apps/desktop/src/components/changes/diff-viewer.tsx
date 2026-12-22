import { diffLines, type Change } from "diff";
import { Check, FileDiff, X } from "lucide-react";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { StagedChangeDetail } from "@/types/staged-change";

interface DiffViewerProps {
  detail: StagedChangeDetail;
  busy: boolean;
  error: string | null;
  onAccept: () => void;
  onReject: () => void;
}

export interface DiffPreviewProps {
  relativePath: string;
  changeKind: string | null | undefined;
  baseContent: string | null | undefined;
  proposedContent: string | null | undefined;
  className?: string;
}

interface DiffRow {
  type: "added" | "removed" | "context";
  text: string;
  key: number;
}

function toRows(changes: Change[]): DiffRow[] {
  const rows: DiffRow[] = [];
  let key = 0;

  for (const change of changes) {
    const lines = change.value.split("\n");

    if (lines.at(-1) === "") {
      lines.pop();
    }

    for (const line of lines) {
      rows.push({
        type: change.added ? "added" : change.removed ? "removed" : "context",
        text: line,
        key: (key += 1),
      });
    }
  }

  return rows;
}

export function DiffPreview({
  relativePath,
  changeKind,
  baseContent,
  proposedContent,
  className,
}: DiffPreviewProps) {
  const deleting = changeKind === "delete";
  const creating = changeKind === "create";
  const { rows, added, removed, truncated } = useMemo(() => {
    const changes = diffLines(baseContent ?? "", proposedContent ?? "");
    const allRows = toRows(changes);
    const limit = 1_500;

    return {
      rows: allRows.slice(0, limit),
      added: allRows.filter((row) => row.type === "added").length,
      removed: allRows.filter((row) => row.type === "removed").length,
      truncated: allRows.length > limit,
    };
  }, [baseContent, proposedContent]);

  return (
    <div
      role="group"
      aria-label={`Diff preview: ${relativePath}`}
      className={cn("flex min-h-0 flex-col", className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-3 py-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <FileDiff className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
            <p className="truncate text-xs font-medium text-foreground" title={relativePath}>
              {relativePath}
            </p>
          </div>
          <p className="mt-0.5 text-2xs text-ink-subtle">
            {deleting ? "Delete file" : creating ? "New file" : "Modified file"} · +{added} / −
            {removed}
          </p>
        </div>
        <Badge variant={deleting ? "danger" : creating ? "success" : "accent"}>
          {deleting ? "Delete" : creating ? "Create" : "Modify"}
        </Badge>
      </div>

      <div className="scrollbar-thin max-h-[360px] min-h-0 flex-1 overflow-auto bg-[#0b0e13]">
        {rows.length === 0 ? (
          <p className="px-3 py-4 text-2xs text-ink-subtle">No textual difference.</p>
        ) : (
          <div className="min-w-max py-1 font-mono text-[0.68rem] leading-5">
            {rows.map((row) => (
              <div
                key={row.key}
                className={cn(
                  "flex whitespace-pre px-3",
                  row.type === "added" && "bg-success/[0.08] text-success",
                  row.type === "removed" && "bg-danger/[0.08] text-danger",
                  row.type === "context" && "text-ink-muted",
                )}
              >
                <span className="w-4 shrink-0 select-none text-ink-subtle">
                  {row.type === "added" ? "+" : row.type === "removed" ? "−" : " "}
                </span>
                <span>{row.text || " "}</span>
              </div>
            ))}
          </div>
        )}
        {truncated ? (
          <p className="border-t border-line px-3 py-2 text-2xs text-warning">
            Diff display truncated after 1,500 lines.
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function DiffViewer({ detail, busy, error, onAccept, onReject }: DiffViewerProps) {
  const deleting = detail.summary.changeKind === "delete";

  return (
    <div className="flex min-h-0 flex-col rounded-lg border border-line bg-white/[0.02]">
      <DiffPreview
        relativePath={detail.summary.relativePath}
        changeKind={detail.summary.changeKind}
        baseContent={detail.baseContent}
        proposedContent={detail.proposedContent}
      />

      {error ? (
        <p className="border-t border-line px-3 py-2 text-2xs text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {detail.summary.error ? (
        <p className="border-t border-line px-3 py-2 text-2xs text-danger" role="alert">
          {detail.summary.error}
        </p>
      ) : null}

      <div className="flex shrink-0 items-center gap-1.5 border-t border-line px-3 py-2">
        <Button variant="primary" size="sm" onClick={onAccept} disabled={busy}>
          <Check aria-hidden="true" />
          {deleting ? "Delete file" : "Accept changes"}
        </Button>
        <Button variant="ghost" size="sm" onClick={onReject} disabled={busy}>
          <X aria-hidden="true" />
          Reject
        </Button>
      </div>
    </div>
  );
}
