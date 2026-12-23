import { useState } from "react";
import { FilePreviewPane } from "@/components/projects/file-preview";
import { ProjectFileTree } from "@/components/projects/project-file-tree";
import type { Project } from "@/types/project";

/** The files of a project, to look at only. Remount it to open another project. */
export function ProjectWorkspace({ project }: { project: Project }) {
  const [selectedFile, setSelectedFile] = useState<string | null>(null);

  return (
    <section
      aria-label={project.name}
      className="flex h-[640px] min-h-0 flex-col overflow-hidden rounded-xl border border-line"
    >
      <header className="border-b border-line px-4 py-3">
        <h2 className="truncate text-[0.9375rem] font-semibold leading-6 text-foreground">
          {project.name}
        </h2>
        <p className="truncate font-mono text-xs text-ink-subtle" title={project.rootPath}>
          {project.rootPath}
        </p>
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] md:grid-cols-[minmax(0,280px)_minmax(0,1fr)] md:grid-rows-1">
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
