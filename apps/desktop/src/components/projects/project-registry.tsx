import { FolderGit2, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { Project } from "@/types/project";

interface ProjectRegistryProps {
  projects: Project[];
  activeProjectId: string | null;
  onSelect: (project: Project) => void;
  onRename: (id: string, name: string) => void;
  onRemove: (id: string) => void;
}

function ProjectRegistryCard({
  project,
  active,
  onSelect,
  onRename,
  onRemove,
}: {
  project: Project;
  active: boolean;
  onSelect: (project: Project) => void;
  onRename: (id: string, name: string) => void;
  onRemove: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
  const [name, setName] = useState(project.name);

  useEffect(() => {
    setName(project.name);
  }, [project.name]);

  const handleRename = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();

    if (!trimmed) {
      return;
    }

    onRename(project.id, trimmed);
    setEditing(false);
  };

  return (
    <li
      className={cn(
        "overflow-hidden rounded-lg border transition-colors",
        active ? "border-line-strong bg-white/[0.05]" : "border-line bg-white/[0.02]",
      )}
    >
      <div className="flex items-start gap-1.5 p-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelect(project)}
              aria-pressed={active}
              aria-label={`Open project ${project.name}`}
              className="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/60"
            >
              <FolderGit2
                className={cn("size-3.5 shrink-0", active ? "text-foreground" : "text-ink-subtle")}
                aria-hidden="true"
              />
              <span className="min-w-0 truncate text-xs font-medium text-foreground">
                {project.name}
              </span>
            </button>
            {active ? <Badge variant="neutral">Open</Badge> : null}
          </div>
          <span
            className="mt-1 block truncate px-1.5 font-mono text-[0.65rem] text-ink-subtle"
            title={project.rootPath}
          >
            {project.rootPath}
          </span>
          <span className="mt-1 block px-1.5 text-2xs text-ink-subtle">
            {project.lastOpenedAt
              ? `Last opened ${formatRelativeTime(project.lastOpenedAt)}`
              : "Not opened yet"}
          </span>
        </div>

        <div className="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Rename project ${project.name}`}
            title="Rename project"
            onClick={() => {
              setEditing(true);
              setConfirmingRemoval(false);
            }}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove project ${project.name}`}
            title="Remove project from Kloster"
            onClick={() => {
              setConfirmingRemoval(true);
              setEditing(false);
            }}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {editing ? (
        <form
          onSubmit={handleRename}
          className="flex items-center gap-1.5 border-t border-line bg-white/[0.02] px-2.5 py-2"
        >
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label={`New name for ${project.name}`}
            maxLength={120}
            autoFocus
            className="h-7 text-xs"
          />
          <Button type="submit" size="sm" variant="secondary" disabled={!name.trim()}>
            Save
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </form>
      ) : null}

      {confirmingRemoval ? (
        <div className="border-t border-line bg-danger/[0.04] px-2.5 py-2">
          <p className="text-2xs leading-4 text-ink-muted">
            Remove this project from Kloster? Your files stay on disk and are never deleted.
          </p>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                onRemove(project.id);
                setConfirmingRemoval(false);
              }}
            >
              Remove project
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmingRemoval(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

export function ProjectRegistry({
  projects,
  activeProjectId,
  onSelect,
  onRename,
  onRemove,
}: ProjectRegistryProps) {
  return (
    <ul className="space-y-2" aria-label="Registered projects">
      {projects.map((project) => (
        <ProjectRegistryCard
          key={project.id}
          project={project}
          active={project.id === activeProjectId}
          onSelect={onSelect}
          onRename={onRename}
          onRemove={onRemove}
        />
      ))}
    </ul>
  );
}
