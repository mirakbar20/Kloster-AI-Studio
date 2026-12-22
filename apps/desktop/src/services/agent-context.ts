import { renderProjectContextSnapshot } from "@kloster/agent-core";
import { buildProjectContextSnapshot } from "@/services/durable-agent";
import type { Project } from "@/types/project";

const MAX_CONTEXT_CHARS = 12_000;

function truncate(value: string, max: number): string {
  if (value.length <= max) {
    return value;
  }

  return `${value.slice(0, max)}\n…(context truncated)`;
}

export async function buildDurableContextSnapshot(projectId: string): Promise<string> {
  return buildProjectContextSnapshot(projectId);
}

export async function buildProjectContext(project: Project): Promise<string> {
  const snapshot = await buildDurableContextSnapshot(project.id);
  return truncate(renderProjectContextSnapshot(snapshot), MAX_CONTEXT_CHARS);
}
