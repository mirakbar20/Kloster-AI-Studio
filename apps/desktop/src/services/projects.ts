import { invokeDesktop } from "@/services/tauri";
import type { Project } from "@/types/project";

export async function listProjects(): Promise<Project[]> {
  return invokeDesktop<Project[]>("list_projects");
}

/** Opens the system folder dialog in the native host. Resolves to `null` when it is cancelled. */
export async function addProject(): Promise<Project | null> {
  return invokeDesktop<Project | null>("add_project");
}

export async function renameProject(id: string, name: string): Promise<Project> {
  return invokeDesktop<Project>("rename_project", { id, name });
}

export async function removeProject(id: string): Promise<void> {
  return invokeDesktop<void>("remove_project", { id });
}

export async function markProjectOpened(id: string): Promise<Project> {
  return invokeDesktop<Project>("mark_project_opened", { id });
}
