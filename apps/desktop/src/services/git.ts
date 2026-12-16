import { invokeDesktop } from "@/services/tauri";
import type { GitDiff, GitStatus } from "@/types/git";

export async function getGitStatus(projectId: string): Promise<GitStatus> {
  return invokeDesktop<GitStatus>("get_git_status", { projectId });
}

export async function getGitDiff(projectId: string, path: string): Promise<GitDiff> {
  return invokeDesktop<GitDiff>("get_git_diff", { projectId, path });
}
