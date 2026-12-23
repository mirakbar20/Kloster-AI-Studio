import { Pencil, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n";
import { formatRelativeTime } from "@/i18n/format";
import { cn } from "@/lib/utils";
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
  const { common, projects: t } = useT();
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
    <li className={cn("transition-colors", active && "bg-white/[0.05]")}>
      <div className="flex items-start gap-1 p-2">
        <button
          type="button"
          onClick={() => onSelect(project)}
          aria-pressed={active}
          className="min-w-0 flex-1 rounded-md px-2 py-1 text-left transition-colors hover:bg-white/[0.04]"
        >
          <span className="block truncate text-sm font-medium text-foreground">{project.name}</span>
          <span
            className="block truncate font-mono text-xs leading-5 text-ink-subtle"
            title={project.rootPath}
          >
            {project.rootPath}
          </span>
          <span className="block text-xs text-ink-subtle">
            {project.lastOpenedAt
              ? t.lastOpened(formatRelativeTime(project.lastOpenedAt))
              : t.notOpened}
          </span>
        </button>

        <div className="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.rename(project.name)}
            title={t.renameShort}
            onClick={() => {
              setEditing(true);
              setConfirmingRemoval(false);
            }}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.remove(project.name)}
            title={t.removeShort}
            onClick={() => {
              setConfirmingRemoval(true);
              setEditing(false);
            }}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>

      {editing ? (
        <form onSubmit={handleRename} className="flex flex-wrap items-center gap-2 px-4 pb-3 pt-1">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label={t.newName(project.name)}
            maxLength={120}
            autoFocus
            className="h-9 min-w-0 basis-full text-sm"
          />
          <Button type="submit" size="sm" variant="secondary" disabled={!name.trim()}>
            {common.save}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            {common.cancel}
          </Button>
        </form>
      ) : null}

      {confirmingRemoval ? (
        <div className="px-4 pb-3 pt-1">
          <p className="text-[0.8125rem] leading-5 text-ink-muted">{t.removeQuestion}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                onRemove(project.id);
                setConfirmingRemoval(false);
              }}
            >
              {t.removeAction}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmingRemoval(false)}>
              {common.cancel}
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
  const t = useT().projects;

  return (
    <ul
      className="divide-y divide-line overflow-hidden rounded-xl border border-line"
      aria-label={t.list}
    >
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
