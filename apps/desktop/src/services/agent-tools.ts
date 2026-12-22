import {
  AGENT_TOOL_DEFINITIONS,
  type AgentToolDefinition,
  type AgentToolPending,
  type AgentToolResult,
} from "@kloster/agent-core";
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

export const AGENT_TOOLS: AgentToolDefinition[] = AGENT_TOOL_DEFINITIONS;

function inputPath(input: Record<string, unknown>): string | null {
  if (!("path" in input) || input.path === undefined || input.path === null) {
    return "";
  }

  if (typeof input.path !== "string" || input.path.length > 1_000) {
    return null;
  }

  return input.path;
}

function inputReadRange(
  input: Record<string, unknown>,
): { ok: true; startLine: number; lineCount: number } | { ok: false; error: string } {
  let startLine = 1;
  let lineCount = 400;

  if ("start_line" in input && input.start_line !== undefined) {
    if (
      typeof input.start_line !== "number" ||
      !Number.isInteger(input.start_line) ||
      input.start_line < 1
    ) {
      return { ok: false, error: "start_line must be an integer >= 1." };
    }

    startLine = input.start_line;
  }

  if ("line_count" in input && input.line_count !== undefined) {
    if (
      typeof input.line_count !== "number" ||
      !Number.isInteger(input.line_count) ||
      input.line_count < 1 ||
      input.line_count > 2000
    ) {
      return { ok: false, error: "line_count must be an integer between 1 and 2000." };
    }

    lineCount = input.line_count;
  }

  return { ok: true, startLine, lineCount };
}

function splitFileLines(content: string): string[] {
  if (!content) {
    return [];
  }

  const lines = content.split(/\r?\n/);

  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  return lines;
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

      const visibleEntries = listing.entries.filter(
        (entry) => !isSensitivePath(entry.relativePath),
      );
      const lines = visibleEntries
        .slice(0, 200)
        .map((entry) => `${entry.relativePath}${entry.kind === "directory" ? "/" : ""}`);
      const suffix =
        listing.truncated || visibleEntries.length > 200 ? "\n(listing truncated)" : "";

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

      const range = inputReadRange(input);

      if (!range.ok) {
        return { ok: false, content: "", error: range.error };
      }

      const preview = await readFilePreview(context.projectId, path);

      if (signal?.aborted) {
        return cancelledResult();
      }

      if (preview.isBinary || preview.content === null) {
        return { ok: false, content: "", error: "Binary files cannot be read as text." };
      }

      const lines = splitFileLines(preview.content);

      if (preview.isTruncated && range.startLine > lines.length) {
        return {
          ok: false,
          content: "",
          error: `The file preview was truncated before line ${range.startLine}; request an earlier range.`,
        };
      }

      const requestedEnd = range.startLine - 1 + range.lineCount;
      const sliced = lines.slice(range.startLine - 1, Math.min(requestedEnd, lines.length)).join("\n");
      const rangeNote =
        range.startLine > lines.length && !preview.isTruncated
          ? `\n(range starts after end of file: ${lines.length} lines)`
          : "";
      const previewNote = preview.isTruncated ? "\n(file preview truncated)" : "";

      return {
        ok: true,
        content: cap(`File: ${preview.relativePath}\n${sliced}${rangeNote}${previewNote}`),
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
