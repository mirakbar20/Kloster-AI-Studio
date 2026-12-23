import { Badge } from "@/components/ui/badge";
import { EmptyNote } from "@/components/ui/empty-note";
import { useFilePreview } from "@/hooks/use-project-files";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { cn, formatBytes } from "@/lib/utils";

interface FilePreviewPaneProps {
  projectId: string;
  relativePath: string | null;
  className?: string;
}

export function FilePreviewPane({ projectId, relativePath, className }: FilePreviewPaneProps) {
  const t = useT().projects;
  const preview = useFilePreview(projectId, relativePath);

  if (!relativePath) {
    return (
      <div className={cn("min-h-0 p-4", className)}>
        <EmptyNote title={t.pickFile} detail={t.pickFileDetail} />
      </div>
    );
  }

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 text-xs">
        <p className="min-w-0 truncate font-mono text-foreground" title={relativePath}>
          {relativePath}
        </p>
        <div className="flex shrink-0 items-center gap-2 text-ink-subtle">
          {preview.data ? <span>{formatBytes(preview.data.size)}</span> : null}
          {preview.data?.isTruncated ? <Badge variant="warning">{t.partShown}</Badge> : null}
        </div>
      </div>

      <div
        role="region"
        aria-label={relativePath}
        tabIndex={0}
        className="scrollbar-thin min-h-0 flex-1 overflow-auto focus-visible:outline-offset-[-2px]"
      >
        {preview.isPending ? (
          <p className="px-4 py-3 text-[0.8125rem] text-ink-subtle">{t.openingFile}</p>
        ) : null}
        {preview.isError ? (
          <p className="px-4 py-3 text-[0.8125rem] text-danger" role="alert">
            {describeError(preview.error)}
          </p>
        ) : null}
        {preview.data?.isBinary ? (
          <EmptyNote title={t.binary} detail={t.binaryDetail} className="p-4" />
        ) : null}
        {preview.data && !preview.data.isBinary ? (
          <pre className="min-h-full whitespace-pre-wrap break-words px-4 py-3 font-mono text-xs leading-5 text-ink-muted">
            {preview.data.content}
          </pre>
        ) : null}
      </div>
    </div>
  );
}
