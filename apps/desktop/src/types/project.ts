export interface Project {
  id: string;
  name: string;
  rootPath: string;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number | null;
}

export type FileEntryKind = "file" | "directory";

export interface FileEntry {
  name: string;
  relativePath: string;
  kind: FileEntryKind;
  size: number | null;
  isSymlink: boolean;
}

export interface DirectoryListing {
  relativePath: string;
  entries: FileEntry[];
  truncated: boolean;
}

export interface FilePreview {
  relativePath: string;
  content: string | null;
  isBinary: boolean;
  isTruncated: boolean;
  size: number;
}

export interface ChatShell {
  id: string;
  projectId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}
