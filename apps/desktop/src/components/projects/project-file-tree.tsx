import {
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  Link2,
  Loader2,
} from "lucide-react";
import { useState } from "react";
import { useDirectoryListing } from "@/hooks/use-project-files";
import { isSensitivePath } from "@/lib/sensitive-files";
import { cn } from "@/lib/utils";
import { toErrorMessage } from "@/services/tauri";
import type { FileEntry } from "@/types/project";

interface ProjectFileTreeProps {
  projectId: string;
  selectedPath: string | null;
  onSelectFile: (relativePath: string) => void;
  className?: string;
}

interface TreeEntryProps {
  entry: FileEntry;
  depth: number;
  projectId: string;
  selectedPath: string | null;
  onSelectFile: (relativePath: string) => void;
}

function indentStyle(depth: number) {
  return { paddingLeft: `${depth * 14 + 8}px` };
}

function DirectoryChildren({
  projectId,
  relativePath,
  depth,
  selectedPath,
  onSelectFile,
}: {
  projectId: string;
  relativePath: string;
  depth: number;
  selectedPath: string | null;
  onSelectFile: (relativePath: string) => void;
}) {
  const listing = useDirectoryListing(projectId, relativePath);

  if (listing.isPending) {
    return (
      <p
        className="flex items-center gap-1.5 py-1 text-2xs text-ink-subtle"
        style={indentStyle(depth)}
      >
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        Loading…
      </p>
    );
  }

  if (listing.isError) {
    return (
      <p className="py-1 text-2xs text-danger" role="alert" style={indentStyle(depth)}>
        {toErrorMessage(listing.error)}
      </p>
    );
  }

  if (!listing.data || listing.data.entries.length === 0) {
    return (
      <p className="py-1 text-2xs text-ink-subtle" style={indentStyle(depth)}>
        Empty folder
      </p>
    );
  }

  const visibleEntries = listing.data.entries.filter(
    (entry) => !isSensitivePath(entry.relativePath),
  );

  if (visibleEntries.length === 0) {
    return (
      <p className="py-1 text-2xs text-ink-subtle" style={indentStyle(depth)}>
        No readable files
      </p>
    );
  }

  return (
    <>
      {visibleEntries.map((entry) => (
        <TreeEntry
          key={entry.relativePath}
          entry={entry}
          depth={depth}
          projectId={projectId}
          selectedPath={selectedPath}
          onSelectFile={onSelectFile}
        />
      ))}
    </>
  );
}

function TreeEntry({ entry, depth, projectId, selectedPath, onSelectFile }: TreeEntryProps) {
  const [expanded, setExpanded] = useState(false);

  if (entry.kind === "directory") {
    return (
      <div>
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs text-ink-muted transition-colors hover:bg-white/[0.045] hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/60"
          style={indentStyle(depth)}
        >
          {expanded ? (
            <ChevronDown className="size-3 shrink-0 text-ink-subtle" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3 shrink-0 text-ink-subtle" aria-hidden="true" />
          )}
          {expanded ? (
            <FolderOpen className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
          ) : (
            <Folder className="size-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
          )}
          <span className="min-w-0 truncate">{entry.name}</span>
          {entry.isSymlink ? (
            <>
              <Link2 className="size-3 shrink-0 text-ink-subtle" aria-hidden="true" />
              <span className="sr-only">symbolic link</span>
            </>
          ) : null}
        </button>

        {expanded ? (
          <DirectoryChildren
            projectId={projectId}
            relativePath={entry.relativePath}
            depth={depth + 1}
            selectedPath={selectedPath}
            onSelectFile={onSelectFile}
          />
        ) : null}
      </div>
    );
  }

  const selected = selectedPath === entry.relativePath;

  return (
    <button
      type="button"
      onClick={() => onSelectFile(entry.relativePath)}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/60",
        selected
          ? "bg-white/[0.06] text-foreground"
          : "text-ink-muted hover:bg-white/[0.045] hover:text-foreground",
      )}
      style={indentStyle(depth)}
    >
      <FileText
        className={cn("size-3.5 shrink-0", selected ? "text-foreground" : "text-ink-subtle")}
        aria-hidden="true"
      />
      <span className="min-w-0 truncate">{entry.name}</span>
      {entry.isSymlink ? (
        <>
          <Link2 className="size-3 shrink-0 text-ink-subtle" aria-hidden="true" />
          <span className="sr-only">symbolic link</span>
        </>
      ) : null}
    </button>
  );
}

export function ProjectFileTree({
  projectId,
  selectedPath,
  onSelectFile,
  className,
}: ProjectFileTreeProps) {
  const rootListing = useDirectoryListing(projectId, "");
  const visibleRootEntries =
    rootListing.data?.entries.filter((entry) => !isSensitivePath(entry.relativePath)) ?? [];

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <h3 className="text-2xs font-medium uppercase tracking-[0.12em] text-ink-subtle">Files</h3>
        <span className="text-2xs text-ink-subtle">Read-only</span>
      </div>

      <div
        className="scrollbar-thin min-h-0 flex-1 overflow-y-auto py-1"
        aria-label="Project files"
      >
        {rootListing.isPending ? (
          <p className="flex items-center gap-1.5 px-3 py-2 text-xs text-ink-subtle">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            Loading files…
          </p>
        ) : null}

        {rootListing.isError ? (
          <p className="px-3 py-2 text-xs text-danger" role="alert">
            {toErrorMessage(rootListing.error)}
          </p>
        ) : null}

        {visibleRootEntries.map((entry) => (
          <TreeEntry
            key={entry.relativePath}
            entry={entry}
            depth={0}
            projectId={projectId}
            selectedPath={selectedPath}
            onSelectFile={onSelectFile}
          />
        ))}

        {rootListing.data && visibleRootEntries.length === 0 ? (
          <p className="px-3 py-2 text-xs text-ink-subtle">No readable files.</p>
        ) : null}

        {rootListing.data?.truncated ? (
          <p className="px-3 py-2 text-2xs text-ink-subtle">
            Listing stopped at the entry limit. Large folders open incrementally.
          </p>
        ) : null}
      </div>
    </div>
  );
}
