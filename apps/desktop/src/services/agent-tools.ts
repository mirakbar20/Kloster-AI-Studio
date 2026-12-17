import type { AgentToolDefinition, AgentToolPending, AgentToolResult } from "@kloster/agent-core";
import { applyPatch as applyUnifiedPatch } from "diff";
import { isSensitivePath } from "@/lib/sensitive-files";
import { searchProjectFiles, getProjectInfo } from "@/services/agent";
import { listDirectory, readFilePreview } from "@/services/files";
import { proposeCommand, rejectCommand } from "@/services/commands";
import { rejectStagedChange, stageFileChange } from "@/services/staged-changes";
import { toErrorMessage } from "@/services/tauri";

const MAX_TOOL_CONTENT = 12_000;
const MAX_PATCH_CHARS = 256 * 1024;
const MAX_PROPOSED_FILE_CHARS = 1024 * 1024;

export const AGENT_TOOLS: AgentToolDefinition[] = [
  {
    name: "list_files",
    description:
      'List entries in a project-relative directory. Input: {"path":"src"} (omit path for the root).',
    parameters: {
      type: "object",
      properties: { path: { type: "string", description: "Project-relative directory path." } },
      additionalProperties: false,
    },
  },
  {
    name: "read_file",
    description: 'Read a text file inside the project. Input: {"path":"src/main.ts"}.',
    parameters: {
      type: "object",
      properties: { path: { type: "string", description: "Project-relative file path." } },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    name: "search_files",
    description: 'Search project file paths and text contents. Input: {"query":"authentication"}.',
    parameters: {
      type: "object",
      properties: { query: { type: "string", description: "Search text (1-100 chars)." } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "project_info",
    description:
      "Return the project root, top-level entries, and common manifest flags. Input: {}.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "create_file",
    description:
      'Stage a new project file for user approval. Input: {"path":"src/new.ts","content":"..."}.',
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "New project-relative file path." },
        content: { type: "string", description: "Full UTF-8 file content." },
      },
      required: ["path", "content"],
      additionalProperties: false,
    },
  },
  {
    name: "edit_file",
    description:
      'Stage a full-file replacement for user approval. Read the file first. Input: {"path":"src/main.ts","content":"..."}.',
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Existing project-relative file path." },
        content: { type: "string", description: "Full replacement UTF-8 content." },
      },
      required: ["path", "content"],
      additionalProperties: false,
    },
  },
  {
    name: "apply_patch",
    description:
      'Stage a unified diff (---/+++/@@ hunks) against an existing text file for user approval. Read the file first. Input: {"path":"src/main.ts","patch":"--- a/src/main.ts\\n+++ b/src/main.ts\\n@@ ..."}. Use create_file or delete_file for new or removed files.',
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Existing project-relative file path." },
        patch: { type: "string", description: "Unified diff against the current file content." },
      },
      required: ["path", "patch"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_file",
    description:
      'Stage a file deletion for user approval. The file is not removed until the user accepts the change. Input: {"path":"src/obsolete.ts"}.',
    parameters: {
      type: "object",
      properties: { path: { type: "string", description: "Existing project-relative file path." } },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    name: "propose_command",
    description:
      'Stage a terminal command for explicit user approval. Input: {"program":"pnpm","arguments":["test"],"cwd":"","reason":"Run tests"}.',
    parameters: {
      type: "object",
      properties: {
        program: { type: "string", description: "PATH executable name, no shell." },
        arguments: {
          type: "array",
          items: { type: "string" },
          description: "Argument array (one per line in the UI).",
        },
        cwd: { type: "string", description: "Optional project-relative working directory." },
        reason: { type: "string", description: "Short reason shown before approval." },
      },
      required: ["program"],
      additionalProperties: false,
    },
  },
];

function inputPath(input: Record<string, unknown>): string | null {
  if (!("path" in input) || input.path === undefined || input.path === null) {
    return "";
  }

  if (typeof input.path !== "string" || input.path.length > 1_000) {
    return null;
  }

  return input.path;
}

function inputQuery(input: Record<string, unknown>): string | null {
  if (typeof input.query !== "string") {
    return null;
  }

  const query = input.query.trim();
  return query.length > 0 && query.length <= 100 ? query : null;
}

function cap(value: string): string {
  return value.length > MAX_TOOL_CONTENT
    ? `${value.slice(0, MAX_TOOL_CONTENT)}\n…(tool output truncated)`
    : value;
}

function cancelledResult(): AgentToolResult {
  return {
    ok: false,
    content: "",
    error: "The tool call was cancelled.",
    errorCode: "cancelled",
  };
}

export async function rejectPendingAgentOperation(pending: AgentToolPending): Promise<void> {
  if (pending.kind === "staged_change") {
    await rejectStagedChange(pending.id);
  } else {
    await rejectCommand(pending.id);
  }
}

async function cleanupStagedAfterAbort(
  signal: AbortSignal | undefined,
  changeId: string,
): Promise<AgentToolResult | null> {
  if (!signal?.aborted) {
    return null;
  }

  try {
    await rejectPendingAgentOperation({ kind: "staged_change", id: changeId });
  } catch {
    // The cancellation result is still the primary outcome.
  }

  return cancelledResult();
}

async function cleanupCommandAfterAbort(
  signal: AbortSignal | undefined,
  commandId: string,
): Promise<AgentToolResult | null> {
  if (!signal?.aborted) {
    return null;
  }

  try {
    await rejectPendingAgentOperation({ kind: "command", id: commandId });
  } catch {
    // The cancellation result is still the primary outcome.
  }

  return cancelledResult();
}

export interface AgentToolContext {
  projectId: string;
  chatId?: string | null;
  runId?: string | null;
}

export async function executeAgentTool(
  context: AgentToolContext,
  name: string,
  input: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<AgentToolResult> {
  try {
    if (signal?.aborted) {
      return cancelledResult();
    }

    if (name === "list_files") {
      const path = inputPath(input);

      if (path === null) {
        return { ok: false, content: "", error: "path must be a string." };
      }

      const listing = await listDirectory(context.projectId, path);

      if (signal?.aborted) {
        return cancelledResult();
      }

      const lines = listing.entries
        .filter((entry) => !isSensitivePath(entry.relativePath))
        .slice(0, 200)
        .map((entry) => `${entry.relativePath}${entry.kind === "directory" ? "/" : ""}`);
      const suffix = listing.truncated ? "\n(listing truncated)" : "";

      return {
        ok: true,
        content: cap(`${listing.relativePath || "."}\n${lines.join("\n")}${suffix}`),
      };
    }

    if (name === "read_file") {
      const path = inputPath(input);

      if (!path) {
        return { ok: false, content: "", error: "read_file needs a non-empty path." };
      }

      if (isSensitivePath(path)) {
        return {
          ok: false,
          content: "",
          error: "Sensitive files are excluded from agent context.",
        };
      }

      const preview = await readFilePreview(context.projectId, path);

      if (signal?.aborted) {
        return cancelledResult();
      }

      if (preview.isBinary || preview.content === null) {
        return { ok: false, content: "", error: "Binary files cannot be read as text." };
      }

      return {
        ok: true,
        content: cap(
          `File: ${preview.relativePath}\n${preview.content}${
            preview.isTruncated ? "\n(file preview truncated)" : ""
          }`,
        ),
      };
    }

    if (name === "search_files") {
      const query = inputQuery(input);

      if (!query) {
        return { ok: false, content: "", error: "search_files needs a query (1-100 chars)." };
      }

      const hits = await searchProjectFiles(context.projectId, query, 20);

      if (signal?.aborted) {
        return cancelledResult();
      }

      const content = hits
        .map((hit) =>
          hit.snippet
            ? `${hit.relativePath} [content]\n${hit.snippet}`
            : `${hit.relativePath} [path]`,
        )
        .join("\n\n");

      return {
        ok: true,
        content: cap(content || "No matches."),
      };
    }

    if (name === "project_info") {
      const info = await getProjectInfo(context.projectId);

      if (signal?.aborted) {
        return cancelledResult();
      }

      return {
        ok: true,
        content: cap(JSON.stringify(info, null, 2)),
      };
    }

    if (name === "apply_patch") {
      const path = inputPath(input);
      const patch = typeof input.patch === "string" ? input.patch : null;

      if (!path) {
        return {
          ok: false,
          content: "",
          error: "apply_patch needs a non-empty project-relative path.",
        };
      }

      if (!patch || patch.trim().length === 0) {
        return { ok: false, content: "", error: "apply_patch needs a unified diff patch." };
      }

      if (patch.length > MAX_PATCH_CHARS) {
        return { ok: false, content: "", error: "Patch exceeds the 256 KiB limit." };
      }

      if (patch.includes("\0")) {
        return { ok: false, content: "", error: "Binary patches are not supported." };
      }

      if (isSensitivePath(path)) {
        return {
          ok: false,
          content: "",
          error: "Sensitive files cannot be staged for edits.",
        };
      }

      const preview = await readFilePreview(context.projectId, path);

      if (signal?.aborted) {
        return cancelledResult();
      }

      if (preview.isBinary || preview.content === null) {
        return { ok: false, content: "", error: "Binary files cannot be patched as text." };
      }

      if (preview.isTruncated) {
        return {
          ok: false,
          content: "",
          error: "File is too large for unified patch preview; use edit_file or a narrower target.",
        };
      }

      let patched: string | false;

      try {
        patched = applyUnifiedPatch(preview.content, patch);
      } catch (error) {
        return {
          ok: false,
          content: "",
          error: `Patch could not be applied: ${toErrorMessage(error)}`,
        };
      }

      if (patched === false) {
        return {
          ok: false,
          content: "",
          error: "Patch did not apply cleanly to the current file content.",
        };
      }

      if (patched === preview.content) {
        return {
          ok: false,
          content: "",
          error: "Patch did not change the file content.",
        };
      }

      if (patched.length > MAX_PROPOSED_FILE_CHARS) {
        return { ok: false, content: "", error: "Patched file exceeds the 1 MiB limit." };
      }

      if (signal?.aborted) {
        return cancelledResult();
      }

      const detail = await stageFileChange({
        projectId: context.projectId,
        chatId: context.chatId,
        agentRunId: context.runId,
        relativePath: path,
        changeKind: "modify",
        content: patched,
      });
      const cancelled = await cleanupStagedAfterAbort(signal, detail.summary.id);

      if (cancelled) {
        return cancelled;
      }

      return {
        ok: true,
        content: `Staged unified patch for ${path} as change ${detail.summary.id}. Awaiting explicit user approval; nothing was written.`,
        pending: { kind: "staged_change", id: detail.summary.id },
      };
    }

    if (name === "delete_file") {
      const path = inputPath(input);

      if (!path) {
        return {
          ok: false,
          content: "",
          error: "delete_file needs a non-empty project-relative path.",
        };
      }

      if (isSensitivePath(path)) {
        return {
          ok: false,
          content: "",
          error: "Sensitive files cannot be staged for deletion.",
        };
      }

      if (signal?.aborted) {
        return cancelledResult();
      }

      const detail = await stageFileChange({
        projectId: context.projectId,
        chatId: context.chatId,
        agentRunId: context.runId,
        relativePath: path,
        changeKind: "delete",
        content: "",
      });
      const cancelled = await cleanupStagedAfterAbort(signal, detail.summary.id);

      if (cancelled) {
        return cancelled;
      }

      return {
        ok: true,
        content: `Staged deletion of ${path} as change ${detail.summary.id}. Awaiting explicit user approval; nothing was removed.`,
        pending: { kind: "staged_change", id: detail.summary.id },
      };
    }

    if (name === "create_file" || name === "edit_file") {
      const path = inputPath(input);
      const content = typeof input.content === "string" ? input.content : null;

      if (!path) {
        return {
          ok: false,
          content: "",
          error: `${name} needs a non-empty project-relative path.`,
        };
      }

      if (content === null) {
        return {
          ok: false,
          content: "",
          error: `${name} needs a string content field.`,
        };
      }

      if (isSensitivePath(path)) {
        return {
          ok: false,
          content: "",
          error: "Sensitive files cannot be staged for edits.",
        };
      }

      if (content.length > 1024 * 1024) {
        return {
          ok: false,
          content: "",
          error: "Proposed content exceeds the 1 MiB limit.",
        };
      }

      if (signal?.aborted) {
        return cancelledResult();
      }

      const detail = await stageFileChange({
        projectId: context.projectId,
        chatId: context.chatId,
        agentRunId: context.runId,
        relativePath: path,
        changeKind: name === "create_file" ? "create" : "modify",
        content,
      });
      const cancelled = await cleanupStagedAfterAbort(signal, detail.summary.id);

      if (cancelled) {
        return cancelled;
      }

      return {
        ok: true,
        content: `Staged ${
          name === "create_file" ? "new file" : "edit"
        } ${path} as change ${detail.summary.id}. Awaiting explicit user approval; nothing was written.`,
        pending: { kind: "staged_change", id: detail.summary.id },
      };
    }

    if (name === "propose_command") {
      const program = typeof input.program === "string" ? input.program.trim() : "";
      const argumentsList =
        Array.isArray(input.arguments) && input.arguments.every((item) => typeof item === "string")
          ? (input.arguments as string[])
          : null;
      const cwd = typeof input.cwd === "string" ? input.cwd : "";
      const reason = typeof input.reason === "string" ? input.reason : undefined;

      if (!program) {
        return { ok: false, content: "", error: "propose_command needs a program." };
      }

      if (!argumentsList) {
        return {
          ok: false,
          content: "",
          error: "propose_command needs an array of string arguments.",
        };
      }

      if (signal?.aborted) {
        return cancelledResult();
      }

      const detail = await proposeCommand({
        projectId: context.projectId,
        chatId: context.chatId,
        agentRunId: context.runId,
        program,
        arguments: argumentsList,
        cwdRelative: cwd,
        reason,
      });
      const cancelled = await cleanupCommandAfterAbort(signal, detail.summary.id);

      if (cancelled) {
        return cancelled;
      }

      return {
        ok: true,
        content: `Staged command ${detail.summary.id}: ${detail.summary.program} ${detail.summary.arguments.join(
          " ",
        )} (risk ${detail.summary.riskLevel}). Awaiting explicit user approval; nothing was executed.`,
        pending: { kind: "command", id: detail.summary.id },
      };
    }

    return {
      ok: false,
      content: "",
      error: "This tool is not allowed.",
      errorCode: "unknown_tool",
    };
  } catch (error) {
    if (signal?.aborted) {
      return cancelledResult();
    }

    return {
      ok: false,
      content: "",
      error: toErrorMessage(error),
      errorCode: "tool_error",
    };
  }
}
