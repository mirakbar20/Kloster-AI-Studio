import { DesktopOnlyError, invokeDesktop, isDesktopRuntime } from "@/services/tauri";
import type { Project } from "@/types/project";

export async function listProjects(): Promise<Project[]> {
  return invokeDesktop<Project[]>("list_projects");
}

export async function addProject(path: string): Promise<Project> {
  return invokeDesktop<Project>("add_project", { path });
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

export async function pickProjectFolder(): Promise<string | null> {
  if (!isDesktopRuntime()) {
    throw new DesktopOnlyError();
  }

  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Open project folder",
  });

  return typeof selected === "string" ? selected : null;
}
