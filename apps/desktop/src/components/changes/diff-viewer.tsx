import { Check, FileDiff, X } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { buildDiff, type DiffRow } from "@/components/changes/diff-rows";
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
  /** Leave out the path and counts when the surrounding card already shows them. */
  hideHeader?: boolean;
}

function DiffRowLine({ row }: { row: DiffRow }) {
  return (
    <div
      className={cn(
        "flex whitespace-pre pr-3",
        row.type === "added" && "bg-success/[0.08] text-success",
        row.type === "removed" && "bg-danger/[0.08] text-danger",
        row.type === "context" && "text-ink-muted",
      )}
    >
      <span
        data-line={row.line}
        className="w-12 shrink-0 select-none pr-3 text-right text-ink-subtle before:content-[attr(data-line)]"
        aria-hidden="true"
      />
      <span className="w-4 shrink-0 select-none text-ink-subtle">
        {row.type === "added" ? "+" : row.type === "removed" ? "−" : " "}
      </span>
      <span>{row.text || " "}</span>
    </div>
  );
}

export function DiffPreview({
  relativePath,
  changeKind,
  baseContent,
  proposedContent,
  className,
  hideHeader = false,
}: DiffPreviewProps) {
  const deleting = changeKind === "delete";
  const creating = changeKind === "create";
  const [openGaps, setOpenGaps] = useState<ReadonlySet<number>>(new Set());
  const { blocks, added, removed, truncated } = useMemo(
    () => buildDiff(baseContent, proposedContent),
    [baseContent, proposedContent],
  );

  return (
    <div
      role="group"
      aria-label={`Diff preview: ${relativePath}`}
      className={cn("flex min-h-0 flex-col", className)}
    >
      {hideHeader ? null : (
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-3 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <FileDiff className="size-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
              <p className="truncate text-xs font-medium text-foreground" title={relativePath}>
                {relativePath}
              </p>
            </div>
            <p className="mt-0.5 text-2xs text-ink-subtle">
              {deleting ? "Delete file" : creating ? "New file" : "Modified file"} · +{added} / −
              {removed}
            </p>
          </div>
          <Badge variant={deleting ? "danger" : creating ? "success" : "neutral"}>
            {deleting ? "Delete" : creating ? "Create" : "Modify"}
          </Badge>
        </div>
      )}

      <div
        className="scrollbar-thin max-h-[360px] min-h-0 flex-1 overflow-auto bg-[#0b0e13]"
        tabIndex={0}
      >
        {added + removed === 0 ? (
          <p className="px-3 py-4 text-xs text-ink-subtle">No textual difference.</p>
        ) : (
          <div className="min-w-max py-1 font-mono text-xs leading-5">
            {blocks.map((block, index) => {
              if (block.rows) {
                return (
                  <Fragment key={index}>
                    {block.rows.map((row) => (
                      <DiffRowLine key={row.key} row={row} />
                    ))}
                  </Fragment>
                );
              }

              if (openGaps.has(block.gap.key)) {
                return (
                  <Fragment key={index}>
                    {block.gap.rows.map((row) => (
                      <DiffRowLine key={row.key} row={row} />
                    ))}
                  </Fragment>
                );
              }

              const { key, rows } = block.gap;

              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => setOpenGaps((current) => new Set(current).add(key))}
                  className="sticky left-0 block py-1 pl-16 pr-3 text-left font-sans text-xs text-ink-subtle transition-colors hover:text-foreground focus-visible:outline-offset-[-2px]"
                >
                  Show {rows.length.toLocaleString("en-US")} unchanged lines
                </button>
              );
            })}
          </div>
        )}
        {truncated ? (
          <p className="border-t border-line px-3 py-2 text-xs text-warning">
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
        <Button variant="decision" size="sm" onClick={onAccept} disabled={busy}>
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
