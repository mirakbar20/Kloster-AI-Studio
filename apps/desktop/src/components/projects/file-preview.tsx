import { FileText, Loader2, ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { useFilePreview } from "@/hooks/use-project-files";
import { cn, formatBytes } from "@/lib/utils";
import { toErrorMessage } from "@/services/tauri";

interface FilePreviewPaneProps {
  projectId: string;
  relativePath: string | null;
  className?: string;
}

export function FilePreviewPane({ projectId, relativePath, className }: FilePreviewPaneProps) {
  const preview = useFilePreview(projectId, relativePath);

  if (!relativePath) {
    return (
      <div className={cn("flex min-h-0 items-center justify-center p-6", className)}>
        <EmptyState
          icon={FileText}
          title="Select a file"
          description="Preview any text file inside this project. Files are read directly from the granted folder and never modified."
        />
      </div>
    );
  }

  const fileName = relativePath.split("/").at(-1) ?? relativePath;

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-foreground" title={relativePath}>
            {fileName}
          </p>
          <p className="truncate font-mono text-2xs text-ink-subtle" title={relativePath}>
            {relativePath}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {preview.data ? (
            <span className="text-2xs text-ink-subtle">{formatBytes(preview.data.size)}</span>
          ) : null}
          {preview.data?.isTruncated ? (
            <span className="rounded border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-2xs text-warning">
              Truncated
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1 text-2xs text-ink-subtle">
            <ShieldCheck className="size-3" aria-hidden="true" />
            Read-only
          </span>
        </div>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">
        {preview.isPending ? (
          <p className="flex items-center gap-1.5 px-3 py-3 text-xs text-ink-subtle">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            Opening file…
          </p>
        ) : null}

        {preview.isError ? (
          <p className="px-3 py-3 text-xs text-danger" role="alert">
            {toErrorMessage(preview.error)}
          </p>
        ) : null}

        {preview.data?.isBinary ? (
          <div className="flex h-full items-center justify-center p-6">
            <EmptyState
              icon={FileText}
              title="Binary file"
              description="This file is not text, so it is not rendered in the preview. Nothing was modified."
            />
          </div>
        ) : null}

        {preview.data && !preview.data.isBinary ? (
          <pre className="min-h-full whitespace-pre-wrap break-words p-3 font-mono text-[0.72rem] leading-5 text-ink-muted">
            {preview.data.content}
          </pre>
        ) : null}
      </div>
    </div>
  );
}
