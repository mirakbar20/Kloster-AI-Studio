import { Badge } from "@/components/ui/badge";
import { FilePreviewPane } from "@/components/projects/file-preview";
import { ProjectFileTree } from "@/components/projects/project-file-tree";
import { useEffect, useState } from "react";
import type { Project } from "@/types/project";

interface ProjectWorkspaceProps {
  project: Project;
}

export function ProjectWorkspace({ project }: ProjectWorkspaceProps) {
  const [selectedFile, setSelectedFile] = useState<string | null>(null);

  useEffect(() => {
    setSelectedFile(null);
  }, [project.id]);

  return (
    <section className="flex h-[560px] min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-surface/50">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-foreground">{project.name}</h2>
          <p className="truncate font-mono text-2xs text-ink-subtle" title={project.rootPath}>
            {project.rootPath}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Badge variant="success">Granted</Badge>
          <Badge variant="outline">Scoped access</Badge>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
        <ProjectFileTree
          projectId={project.id}
          selectedPath={selectedFile}
          onSelectFile={setSelectedFile}
          className="min-h-0 border-b border-line md:border-b-0 md:border-r"
        />
        <FilePreviewPane projectId={project.id} relativePath={selectedFile} className="min-h-0" />
      </div>
    </section>
  );
}
