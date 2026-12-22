import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import {
  FINISH_TOOL_NAME,
  PLAN_TOOL_NAME,
  runAgentLoop,
  trimMessages,
  type AgentLoopEvent,
  type AgentModelMessage,
  type AgentModelResponse,
} from "@kloster/agent-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isSensitivePath } from "@/lib/sensitive-files";
import { buildProjectContext } from "@/services/agent-context";
import { toChatMessages } from "@/services/agent-model";
import { AGENT_TOOLS, executeAgentTool, type AgentToolContext } from "@/services/agent-tools";
import type { DirectoryListing, FilePreview, Project } from "@/types/project";

vi.mock("@/services/ai", () => ({
  startCompletionStream: vi.fn(),
}));

const serviceMocks = vi.hoisted(() => ({
  buildProjectContextSnapshot: vi.fn(),
  listDirectory: vi.fn(),
  readFilePreview: vi.fn(),
  searchProjectFiles: vi.fn(),
  getProjectInfo: vi.fn(),
  stageFileChange: vi.fn(),
  rejectStagedChange: vi.fn(),
  proposeCommand: vi.fn(),
  rejectCommand: vi.fn(),
  applyStagedChange: vi.fn(),
  approveCommand: vi.fn(),
  cancelCommand: vi.fn(),
}));

vi.mock("@/services/files", () => ({
  listDirectory: serviceMocks.listDirectory,
  readFilePreview: serviceMocks.readFilePreview,
}));

vi.mock("@/services/agent", () => ({
  searchProjectFiles: serviceMocks.searchProjectFiles,
  getProjectInfo: serviceMocks.getProjectInfo,
}));

vi.mock("@/services/durable-agent", () => ({
  buildProjectContextSnapshot: serviceMocks.buildProjectContextSnapshot,
}));

vi.mock("@/services/staged-changes", () => ({
  stageFileChange: serviceMocks.stageFileChange,
  rejectStagedChange: serviceMocks.rejectStagedChange,
  applyStagedChange: serviceMocks.applyStagedChange,
}));

vi.mock("@/services/commands", () => ({
  proposeCommand: serviceMocks.proposeCommand,
  rejectCommand: serviceMocks.rejectCommand,
  approveCommand: serviceMocks.approveCommand,
  cancelCommand: serviceMocks.cancelCommand,
}));

type Staged = {
  summary: {
    id: string;
    projectId: string;
    chatId: string | null;
    agentRunId: string | null;
    relativePath: string;
    changeKind: string;
    status: string;
    error: null;
    createdAt: number;
    updatedAt: number;
  };
  baseContent: string | null;
  proposedContent: string;
};

const fixture = {
  root: "",
  project: null as Project | null,
  staged: new Map<string, Staged>(),
  commands: new Map<string, unknown>(),
};

function resolveInside(relativePath: string): string {
  const target = resolve(fixture.root, relativePath);
  const rootPrefix = fixture.root.endsWith(sep) ? fixture.root : `${fixture.root}${sep}`;

  if (target !== fixture.root && !target.startsWith(rootPrefix)) {
    throw new Error("Path escapes the fixture project.");
  }

  return target;
}

function listDirectory(_projectId: string, relativePath: string): DirectoryListing {
  const directory = resolveInside(relativePath);
  const entries = readdirSync(directory, { withFileTypes: true })
    .map((entry) => {
      const childRelative = relative(fixture.root, resolve(directory, entry.name)).replaceAll(
        "\\",
        "/",
      );
      return {
        name: entry.name,
        relativePath: childRelative,
        kind: entry.isDirectory() ? ("directory" as const) : ("file" as const),
        size: entry.isFile() ? (existsSync(resolve(directory, entry.name)) ? 1 : null) : null,
        isSymlink: false,
      };
    })
    .filter((entry) => !isSensitivePath(entry.relativePath))
    .sort((left, right) => {
      if (left.kind !== right.kind) return left.kind === "directory" ? -1 : 1;
      return left.name.localeCompare(right.name);
    });

  return { relativePath, entries, truncated: false };
}

function readFilePreview(_projectId: string, relativePath: string): FilePreview {
  if (isSensitivePath(relativePath)) {
    throw new Error("Sensitive files such as .env and private keys cannot be previewed.");
  }

  const target = resolveInside(relativePath);
  const content = readFileSync(target, "utf8");
  return {
    relativePath,
    content,
    isBinary: false,
    isTruncated: false,
    size: Buffer.byteLength(content),
  };
}

function installServiceDoubles() {
  serviceMocks.listDirectory.mockImplementation(async (projectId: string, path: string) =>
    listDirectory(projectId, path),
  );
  serviceMocks.readFilePreview.mockImplementation(async (projectId: string, path: string) =>
    readFilePreview(projectId, path),
  );
  serviceMocks.searchProjectFiles.mockResolvedValue([]);
  serviceMocks.buildProjectContextSnapshot.mockImplementation(async () =>
    JSON.stringify({
      schemaVersion: 1,
      capturedAt: 1,
      capturedBy: "native",
      workspaceFingerprint: `v2:${"a".repeat(64)}`,
      projectName: "Flow Fixture",
      topLevelEntries: listDirectory("project-1", "").entries.map((entry) =>
        entry.kind === "directory" ? `${entry.name}/` : entry.name,
      ),
      manifests: {
        readme: true,
        git: false,
        packageJson: true,
        cargoToml: false,
        pyproject: false,
      },
      truncated: false,
      refreshReason: "initial",
    }),
  );
  serviceMocks.getProjectInfo.mockImplementation(async () => ({
    name: "Flow Fixture",
    rootPath: fixture.root,
    topLevelEntries: listDirectory("project-1", "").entries.map((entry) =>
      entry.kind === "directory" ? `${entry.name}/` : entry.name,
    ),
    hasReadme: true,
    hasGit: false,
    hasPackageJson: true,
    hasCargoToml: false,
    hasPyproject: false,
  }));
  serviceMocks.stageFileChange.mockImplementation(async (input: Record<string, unknown>) => {
    const relativePath = String(input.relativePath);
    const changeKind = String(input.changeKind);
    const content = String(input.content);

    if (isSensitivePath(relativePath)) {
      throw new Error("Sensitive files cannot be staged for edits.");
    }

    const id = `change-${fixture.staged.size + 1}`;
    const target = resolveInside(relativePath);
    const baseContent = existsSync(target) ? readFileSync(target, "utf8") : null;
    const staged: Staged = {
      summary: {
        id,
        projectId: String(input.projectId),
        chatId: (input.chatId as string | null) ?? null,
        agentRunId: (input.agentRunId as string | null) ?? null,
        relativePath,
        changeKind,
        status: "pending",
        error: null,
        createdAt: 1,
        updatedAt: 1,
      },
      baseContent,
      proposedContent: content,
    };
    fixture.staged.set(id, staged);
    return staged;
  });
  serviceMocks.rejectStagedChange.mockImplementation(async (id: string) => {
    const staged = fixture.staged.get(id);
    fixture.staged.delete(id);
    return staged?.summary;
  });
  serviceMocks.proposeCommand.mockImplementation(async (input: Record<string, unknown>) => {
    const id = `command-${fixture.commands.size + 1}`;
    const detail = {
      summary: {
        id,
        projectId: String(input.projectId),
        chatId: (input.chatId as string | null) ?? null,
        agentRunId: (input.agentRunId as string | null) ?? null,
        program: String(input.program),
        arguments: input.arguments as string[],
        cwdRelative: String(input.cwdRelative ?? ""),
        reason: (input.reason as string | null) ?? null,
        riskLevel: "low",
        status: "pending",
        exitCode: null,
        error: null,
        outputTruncated: false,
        timeoutSeconds: 120,
        createdAt: 1,
        startedAt: null,
        finishedAt: null,
      },
      stdout: null,
      stderr: null,
    };
    fixture.commands.set(id, detail);
    return detail;
  });
  serviceMocks.rejectCommand.mockImplementation(async (id: string) => {
    const command = fixture.commands.get(id) as { summary: Record<string, unknown> } | undefined;
    fixture.commands.delete(id);
    return command?.summary;
  });
}

function call(
  id: string,
  name: string,
  args: Record<string, unknown>,
): NonNullable<AgentModelResponse["toolCalls"]>[number] {
  return { id, name, arguments: args };
}

describe("agent provider-shaped flow (normalized contract)", () => {
  beforeEach(() => {
    fixture.root = mkdtempSync(join(tmpdir(), "kloster-agent-flow-"));
    mkdirSync(join(fixture.root, "src"));
    writeFileSync(join(fixture.root, "README.md"), "# Flow Fixture\n");
    writeFileSync(join(fixture.root, "src", "main.ts"), "export const value = 1;\n");
    writeFileSync(join(fixture.root, ".env"), "FLOW_DUMMY=NOT_A_SECRET\n");
    fixture.staged.clear();
    fixture.commands.clear();
    fixture.project = {
      id: "project-1",
      name: "Flow Fixture",
      rootPath: fixture.root,
      createdAt: 1,
      updatedAt: 1,
      lastOpenedAt: null,
    };
    for (const mock of Object.values(serviceMocks)) {
      mock.mockReset();
    }
    installServiceDoubles();
  });

  afterEach(() => {
    rmSync(fixture.root, { recursive: true, force: true });
  });

  const providers = [
    { name: "openai", prefix: "call_" },
    { name: "anthropic", prefix: "toolu_" },
    { name: "google", prefix: "gemini_" },
  ] as const;

  it.each(providers)(
    "completes plan -> read -> staged edit -> finish with valid history for $name",
    async ({ prefix }) => {
      const project = fixture.project as Project;
      const projectContext = await buildProjectContext(project);
      expect(projectContext).toContain("Flow Fixture");
      expect(projectContext).not.toContain(".env");
      expect(projectContext).not.toContain("FLOW_DUMMY");

      const plan = call(`${prefix}plan`, PLAN_TOOL_NAME, {
        steps: ["Inspect src/main.ts", "Stage edit", "Finish"],
      });
      const read = call(`${prefix}read`, "read_file", { path: "src/main.ts" });
      const edit = call(`${prefix}edit`, "edit_file", {
        path: "src/main.ts",
        content: "export const value = 2;\n",
      });
      const finish = call(`${prefix}finish`, FINISH_TOOL_NAME, {
        summary: "Staged src/main.ts; awaiting approval.",
      });
      const script = [plan, read, edit, finish];
      const histories: AgentModelMessage[][] = [];
      const events: AgentLoopEvent[] = [];
      const context: AgentToolContext = { projectId: project.id, chatId: "chat-1", runId: "run-1" };
      const cleanupPending = vi.fn();
      let turn = 0;

      const result = await runAgentLoop({
        goal: "Update src/main.ts from 1 to 2.",
        projectContext,
        tools: AGENT_TOOLS,
        requirePlan: true,
        nativeTools: true,
        cleanupPending,
        signal: new AbortController().signal,
        callModel: async (messages) => {
          histories.push(messages.map((message) => ({ ...message })));
          const next = script[turn];
          turn += 1;
          return { text: "", toolCalls: [next] };
        },
        executeTool: (name, input, signal) => executeAgentTool(context, name, input, signal),
        onEvent: (event) => {
          events.push(event);
        },
      });

      expect(result.status).toBe("completed");
      expect(result.summary).toBe("Staged src/main.ts; awaiting approval.");
      expect(turn).toBe(4);
      expect(events.map((event) => event.kind)).toEqual(["plan", "tool", "tool", "finish"]);
      expect(events[0].detail).toContain("Inspect src/main.ts");

      // Staged only: no direct write and no command execution/approval.
      expect(fixture.staged.size).toBe(1);
      expect(fixture.commands.size).toBe(0);
      expect(serviceMocks.applyStagedChange).not.toHaveBeenCalled();
      expect(serviceMocks.approveCommand).not.toHaveBeenCalled();
      expect(serviceMocks.cancelCommand).not.toHaveBeenCalled();
      expect(cleanupPending).not.toHaveBeenCalled();
      expect(readFileSync(join(fixture.root, "src", "main.ts"), "utf8")).toBe(
        "export const value = 1;\n",
      );

      // History passed to the finish turn must be valid and preserve all tool IDs.
      const beforeFinish = histories[3];
      const trimmed = trimMessages(beforeFinish, 60_000);
      expect(trimmed.ok).toBe(true);
      if (!trimmed.ok) return;
      const converted = toChatMessages(trimmed.messages);
      const assistantIds = new Set(
        converted
          .filter((message) => message.role === "assistant")
          .flatMap((message) => message.toolCalls?.map((toolCall) => toolCall.id) ?? []),
      );
      const resultIds = converted
        .filter((message) => message.role === "tool")
        .map((message) => message.toolCallId);

      expect(resultIds).toEqual([plan.id, read.id, edit.id]);
      expect(resultIds.every((id) => id !== undefined && assistantIds.has(id))).toBe(true);
      expect(resultIds.every((id) => Boolean(id))).toBe(true);
      expect(converted.some((message) => message.toolCallId === plan.id)).toBe(true);

      // Simulate a later human approval outside the agent: only then does the file change.
      const staged = [...fixture.staged.values()][0];
      expect(staged.baseContent).toBe("export const value = 1;\n");
      writeFileSync(resolveInside(staged.summary.relativePath), staged.proposedContent);
      expect(readFileSync(join(fixture.root, "src", "main.ts"), "utf8")).toBe(
        "export const value = 2;\n",
      );

      // Agent tool registry cannot expose direct apply/approve/execute operations.
      expect(AGENT_TOOLS.map((tool) => tool.name)).not.toContain("apply_staged_change");
      expect(AGENT_TOOLS.map((tool) => tool.name)).not.toContain("approve_terminal_command");
      expect(AGENT_TOOLS.map((tool) => tool.name)).not.toContain("execute_command");
    },
  );

  it("keeps sensitive files out of tool context and staging", async () => {
    const project = fixture.project as Project;
    const context: AgentToolContext = { projectId: project.id, chatId: "chat-1", runId: "run-1" };
    const signal = new AbortController().signal;

    const listing = await executeAgentTool(context, "list_files", {}, signal);
    expect(listing.ok).toBe(true);
    expect(listing.content).not.toContain(".env");

    const read = await executeAgentTool(context, "read_file", { path: ".env" }, signal);
    expect(read.ok).toBe(false);
    expect(read.error).toMatch(/sensitive/i);
    expect(read.content).toBe("");

    const edit = await executeAgentTool(
      context,
      "edit_file",
      { path: ".env", content: "FLOW_DUMMY=CHANGED" },
      signal,
    );
    expect(edit.ok).toBe(false);
    expect(edit.error).toMatch(/sensitive/i);
    expect(fixture.staged.size).toBe(0);
    expect(readFileSync(join(fixture.root, ".env"), "utf8")).toBe("FLOW_DUMMY=NOT_A_SECRET\n");
  });

  it("rejects malformed staging arguments without creating pending changes", async () => {
    const project = fixture.project as Project;
    const context: AgentToolContext = { projectId: project.id, chatId: "chat-1", runId: "run-1" };
    const signal = new AbortController().signal;

    const missingContent = await executeAgentTool(
      context,
      "edit_file",
      { path: "src/main.ts" },
      signal,
    );
    expect(missingContent.ok).toBe(false);
    expect(fixture.staged.size).toBe(0);

    const missingPath = await executeAgentTool(
      context,
      "propose_command",
      { arguments: ["test"] },
      signal,
    );
    expect(missingPath.ok).toBe(false);
    expect(fixture.commands.size).toBe(0);

    const malformedNativeArgs = await executeAgentTool(
      context,
      "read_file",
      { _raw: "{invalid" },
      signal,
    );
    expect(malformedNativeArgs.ok).toBe(false);
    expect(malformedNativeArgs.content).toBe("");
  });
});
