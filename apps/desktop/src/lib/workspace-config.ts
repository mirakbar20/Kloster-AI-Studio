import { Bot, MessageSquareText, PencilLine, type LucideIcon } from "lucide-react";
import type { WorkspaceMode } from "@/types/workspace";

export interface ModeDefinition {
  id: WorkspaceMode;
  label: string;
  summary: string;
  permission: string;
  icon: LucideIcon;
}

export const WORKSPACE_MODES: ModeDefinition[] = [
  {
    id: "ask",
    label: "Ask",
    summary: "Explain, review, and reason about code without modifying the project.",
    permission: "Read-only",
    icon: MessageSquareText,
  },
  {
    id: "edit",
    label: "Edit",
    summary: "Propose focused patches and apply only the changes you approve.",
    permission: "Approval required",
    icon: PencilLine,
  },
  {
    id: "agent",
    label: "Agent",
    summary: "Plan multi-step work, use scoped tools, and report every action.",
    permission: "Scoped tools",
    icon: Bot,
  },
];

export function getModeDefinition(mode: WorkspaceMode): ModeDefinition {
  return WORKSPACE_MODES.find((definition) => definition.id === mode) ?? WORKSPACE_MODES[0];
}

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

export interface Milestone {
  phase: string;
  title: string;
  detail: string;
  state: "preview" | "next" | "planned";
}

export const PREVIEW_MILESTONES: Milestone[] = [
  {
    phase: "Now",
    title: "Workspace, projects, and chat",
    detail: "Local grants, BYOK providers, persisted streaming chat, and project-file attachments.",
    state: "preview",
  },
  {
    phase: "Now",
    title: "Durable agent workflow",
    detail: "Persisted runs, recorded plans, live activity, approvals, cancellation, and recovery.",
    state: "preview",
  },
  {
    phase: "Now",
    title: "Scoped file changes",
    detail: "Proposed create/edit diffs, explicit accept/reject, and conflict detection.",
    state: "preview",
  },
  {
    phase: "Now",
    title: "Approved commands and git",
    detail: "Approved commands, output capture, timeout/cancel, and history.",
    state: "preview",
  },
  {
    phase: "Phase 8",
    title: "Release hardening",
    detail: "Packaging, cross-platform QA, accessibility/performance, security sweep.",
    state: "next",
  },
];
