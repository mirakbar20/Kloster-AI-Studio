import type { WorkspaceMode } from "@/types/workspace";

export const WORKSPACE_MODES: WorkspaceMode[] = ["ask", "edit", "agent"];

export const DEFAULT_CONTEXT_EXCLUSIONS = [
  "node_modules/",
  ".git/",
  "dist/",
  "build/",
  ".venv/",
  "__pycache__/",
  ".env",
  ".env.local",
  "*.pem",
  "*.key",
];
