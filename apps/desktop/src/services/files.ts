import type { ChatImage } from "@kloster/ai-protocol";
import { DesktopOnlyError, invokeDesktop, isDesktopRuntime } from "@/services/tauri";
import type { DirectoryListing, FilePreview } from "@/types/project";

export async function listDirectory(
  projectId: string,
  relativePath: string,
): Promise<DirectoryListing> {
  return invokeDesktop<DirectoryListing>("list_directory", { projectId, relativePath });
}

export async function readFilePreview(
  projectId: string,
  relativePath: string,
): Promise<FilePreview> {
  return invokeDesktop<FilePreview>("read_file_preview", { projectId, relativePath });
}

export async function readProjectAttachment(projectId: string, path: string): Promise<FilePreview> {
  return invokeDesktop<FilePreview>("read_project_attachment", {
    projectId,
    path,
    maxBytes: 32 * 1024,
  });
}

export interface ProjectImage {
  relativePath: string;
  size: number;
  image: ChatImage;
}

export async function readProjectImage(projectId: string, path: string): Promise<ProjectImage> {
  return invokeDesktop<ProjectImage>("read_project_image", { projectId, path });
}

export async function pickProjectFile(title: string, defaultPath?: string): Promise<string | null> {
  if (!isDesktopRuntime()) {
    throw new DesktopOnlyError();
  }

  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: false,
    multiple: false,
    title,
    defaultPath,
  });

  return typeof selected === "string" ? selected : null;
}
