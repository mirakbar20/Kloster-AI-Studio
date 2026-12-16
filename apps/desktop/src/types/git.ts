export interface GitStatusEntry {
  path: string;
  originalPath: string | null;
  indexStatus: string;
  worktreeStatus: string;
  untracked: boolean;
}

export interface GitStatus {
  isRepo: boolean;
  branch: string | null;
  upstream: string | null;
  ahead: number | null;
  behind: number | null;
  entries: GitStatusEntry[];
  truncated: boolean;
  error: string | null;
}

export interface GitDiff {
  path: string;
  worktreeDiff: string;
  stagedDiff: string;
  truncated: boolean;
}
