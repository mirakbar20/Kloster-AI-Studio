import { getProjectInfo } from "@/services/agent";
import { listDirectory } from "@/services/files";
import { isSensitiveFileName } from "@/lib/sensitive-files";
import type { Project } from "@/types/project";

const MAX_CONTEXT_CHARS = 12_000;

function truncate(value: string, max: number): string {
  if (value.length <= max) {
    return value;
  }

  return `${value.slice(0, max)}\n…(context truncated)`;
}

export async function buildProjectContext(project: Project): Promise<string> {
  const [info, listing] = await Promise.all([
    getProjectInfo(project.id),
    listDirectory(project.id, ""),
  ]);

  const entries = listing.entries
    .filter((entry) => !isSensitiveFileName(entry.name))
    .slice(0, 60)
    .map((entry) => `${entry.name}${entry.kind === "directory" ? "/" : ""}`)
    .join(", ");

  const manifests = [
    info.hasReadme ? "README" : null,
    info.hasPackageJson ? "package.json" : null,
    info.hasCargoToml ? "Cargo.toml" : null,
    info.hasPyproject ? "pyproject.toml" : null,
    info.hasGit ? ".git" : null,
  ]
    .filter(Boolean)
    .join(", ");

  return truncate(
    [
      `Project: ${info.name}`,
      `Root: ${info.rootPath}`,
      `Top-level entries: ${entries || "(empty)"}`,
      `Detected common files: ${manifests || "(none)"}`,
      "Read relevant files with tools before making claims. Do not inspect secrets automatically.",
      listing.truncated
        ? "The top-level listing was capped; request a directory with list_files if needed."
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
    MAX_CONTEXT_CHARS,
  );
}
